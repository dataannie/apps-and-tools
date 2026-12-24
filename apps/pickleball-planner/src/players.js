import { Oops } from './http.js';
import { addMember } from './group.js';
import { isPast } from '../public/dates.js';

const SPOT = "(SELECT COUNT(*) FROM rsvps WHERE session_id = s.id AND status = 'in') < s.player_limit";
const WAITING = "EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND status = 'pending')";
const SIGNED_UP = "EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND member_id = ?2 AND guest = 0 AND status IN ('in', 'pending'))";

const log = (db, session, text) => db.prepare('INSERT INTO changes (session_id, description) VALUES (?, ?)').bind(session, text).run();
const called = p => (p.guest ? `${p.name}'s guest` : p.name);

/* A session whose players can still change. Organisers can also correct one that has been played. */
async function openSession(db, id, organiser) {
	const s = await db.prepare("SELECT id, starts_at AS start, hours, finalised FROM sessions WHERE id = ? AND status = 'on'").bind(String(id)).first();
	if (!s) throw new Oops(404, 'That session is no longer listed');
	if (s.finalised) throw new Oops(409, 'The cost has been finalised');
	if (!organiser && isPast(s)) throw new Oops(409, 'That session has finished');
	return s;
}

function needName(who) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	return who.role === 'organiser';
}

/* Take a spot if there is one and nobody is waiting, or go to Pending. Returns the status, or '' if nothing changed.
   The limit is checked in the same write, so two people can't both take the last spot. A member who was out
   joins the end of the order, and one who is already signed up keeps their place. A guest needs a host who is signed up. */
async function enter(db, session, member, guest) {
	const id = crypto.randomUUID();
	const { meta } = await db.prepare(
		`INSERT OR REPLACE INTO rsvps (id, session_id, member_id, guest, status)
		SELECT ?1, s.id, ?2, ${guest ? 1 : 0}, CASE WHEN ${SPOT} AND NOT ${WAITING} THEN 'in' ELSE 'pending' END
		FROM sessions s WHERE s.id = ?3 AND ${guest ? '' : 'NOT '}${SIGNED_UP}`,
	).bind(id, member, session).run();
	return meta.changes ? (await db.prepare('SELECT status FROM rsvps WHERE id = ?').bind(id).first()).status : '';
}

/* Take a member and their guests out. Returns how many people left. */
async function leave(db, session, member) {
	const { meta } = await db.prepare("UPDATE rsvps SET status = 'out' WHERE session_id = ? AND member_id = ? AND status <> 'out'").bind(session, member).run();
	return meta.changes;
}
const withGuests = n => (n > 2 ? ' with their guests' : n > 1 ? ' with their guest' : '');

/* Answer In or Out */
export async function rsvp(db, who, { session, answer }) {
	needName(who);
	if (answer !== 'in' && answer !== 'out') throw new Oops(400, 'Answer In or Out');
	const s = await openSession(db, session), { me } = who;
	if (answer === 'in') {
		const status = await enter(db, s.id, me.id);
		if (status) await log(db, s.id, `${me.name} ${status === 'in' ? 'is in' : 'went to pending'}`);
		return;
	}
	let left = await leave(db, s.id, me.id);
	// Someone who never signed up can still say they are out
	if (!left) left = (await db.prepare("INSERT OR IGNORE INTO rsvps (id, session_id, member_id, status) VALUES (?, ?, ?, 'out')").bind(crypto.randomUUID(), s.id, me.id).run()).meta.changes;
	if (left) await log(db, s.id, `${me.name} is out${withGuests(left)}`);
}

/* Add this person's guest, another member, or for organisers someone new to the group. Returns their status. */
export async function addPlayer(db, who, { session, guest, member, name }) {
	const organiser = needName(who), s = await openSession(db, session, organiser);
	let player = who.me;
	if (!guest) {
		if (name !== undefined) {
			if (!organiser) throw new Oops(403, 'Only organisers can do that');
			member = await addMember(db, name);
		}
		player = await db.prepare('SELECT id, name FROM members WHERE id = ? AND removed = 0').bind(String(member)).first();
		if (!player) throw new Oops(404, 'That name is no longer listed');
	}
	const status = await enter(db, s.id, player.id, guest);
	if (!status) throw new Oops(409, guest ? 'Sign up before you add a guest' : `${player.name} is already signed up`);
	await log(db, s.id, `${who.me.name} added ${guest ? 'a guest' : player.name}${status === 'pending' ? ' to pending' : ''}`);
	return status;
}

const find = async (db, id) => {
	const p = await db.prepare(
		`SELECT r.id, r.session_id, r.member_id, r.guest, r.status, m.name FROM rsvps r JOIN members m ON m.id = r.member_id WHERE r.id = ? AND r.status <> 'out'`,
	).bind(String(id)).first();
	if (!p) throw new Oops(404, 'That player is no longer listed');
	return p;
};

/* Organisers can remove anyone. Members can remove their own guests. A guest leaves with their host. */
export async function removePlayer(db, who, { rsvp: id }) {
	const organiser = needName(who), p = await find(db, id);
	if (!organiser && !(p.guest && p.member_id === who.me.id)) throw new Oops(403, 'Only organisers can do that');
	await openSession(db, p.session_id, organiser);
	const left = p.guest ? (await db.prepare("UPDATE rsvps SET status = 'out' WHERE id = ? AND status <> 'out'").bind(p.id).run()).meta.changes
		: await leave(db, p.session_id, p.member_id);
	if (left) await log(db, p.session_id, `${who.me.name} removed ${p.guest && p.member_id === who.me.id ? 'a guest' : called(p)}${withGuests(left)}`);
}

/* Move a pending player In, if there is a spot. They join the end of the player list. */
export async function approve(db, who, { rsvp: id }) {
	const p = await find(db, id);
	if (p.status !== 'pending') throw new Oops(409, `${called(p)} is already in`);
	await openSession(db, p.session_id, true);
	const { meta } = await db.prepare(
		`UPDATE rsvps SET status = 'in', seq = (SELECT MAX(seq) + 1 FROM rsvps)
		WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM sessions s WHERE s.id = rsvps.session_id AND ${SPOT})`,
	).bind(p.id).run();
	if (!meta.changes) throw new Oops(409, 'There are no spots left');
	await log(db, p.session_id, `${who.me.name} approved ${called(p)}`);
}
