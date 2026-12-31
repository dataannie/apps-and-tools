import { Oops } from './http.js';
import { addMember } from './auth.js';
import { isPast, today } from '../public/dates.js';

const SPOT = "(SELECT COUNT(*) FROM rsvps WHERE session_id = s.id AND status = 'in') < COALESCE(s.player_limit, 1e9)";
const WAITING = "EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND status = 'pending')";
// Dropped out late, and still owes a share
const OWES = "status <> 'in' AND late = 1 AND released = ''";
const SIGNED_UP = "EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND member_id = ?2 AND guest = 0 AND status IN ('in', 'pending'))";

/* Add to a session's recent changes */
export const log = (db, session, text) => db.prepare('INSERT INTO changes (session_id, description) VALUES (?, ?)').bind(session, text).run();
const called = p => (p.guest ? `${p.name}'s guest` : p.name);

/* A session whose players can still change. Organisers can also correct one that has been played. */
async function openSession(db, who, id, organiser) {
	const s = await db.prepare(`SELECT id, starts_at AS start, hours, rsvp_by AS "by", finalised, rate_cents FROM sessions WHERE id = ? AND group_id = ? AND status = 'on'`).bind(String(id), who.group).first();
	if (!s) throw new Oops(404, 'That session is no longer listed');
	if (s.finalised) throw new Oops(409, 'The cost has been finalised');
	if (!organiser && isPast(s)) throw new Oops(409, 'That session has finished');
	return s;
}

function needName(who) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	return who.role === 'organiser';
}

/* A player going In after someone dropped out late fills that spot, so the first late dropout who still owes
   is let off. joining is the check, on the session s, that the player is about to go In. */
const fillSpot = (db, session, joining, ...values) => db.prepare(
	`UPDATE rsvps SET released = 'filled' WHERE seq = (SELECT MIN(seq) FROM rsvps WHERE session_id = ?1 AND ${OWES})
	AND EXISTS (SELECT 1 FROM sessions s WHERE s.id = ?1 AND ${joining})`,
).bind(session, ...values);

/* Take a spot if there is one and nobody is waiting, or go to Pending. Without a player limit, everyone goes In. Returns the status, or '' if nothing changed.
   The limit is checked in the same write, so two people can't both take the last spot. A member who was out
   joins the end of the order, and one who is already signed up keeps their place.
   A late dropout takes back their own spot. They still owe while they are pending. */
async function enter(db, session, member) {
	const id = crypto.randomUUID(), free = `${SPOT} AND (s.player_limit IS NULL OR NOT ${WAITING})`, allowed = `NOT ${SIGNED_UP}`;
	const own = 'session_id = s.id AND member_id = ?2 AND guest = 0';
	const before = column => `(SELECT ${column} FROM rsvps WHERE ${own})`;
	const [, { meta }] = await db.batch([
		fillSpot(db, session, `${allowed} AND ${free} AND NOT EXISTS (SELECT 1 FROM rsvps WHERE ${own} AND ${OWES})`, member),
		db.prepare(
			`INSERT OR REPLACE INTO rsvps (id, session_id, member_id, status, late, released)
			SELECT ?3, session, ?2, status, CASE status WHEN 'in' THEN 0 ELSE COALESCE(late, 0) END, CASE status WHEN 'in' THEN '' ELSE COALESCE(released, '') END
			FROM (SELECT s.id AS session, CASE WHEN ${free} THEN 'in' ELSE 'pending' END AS status, ${before('late')} AS late, ${before('released')} AS released
				FROM sessions s WHERE s.id = ?1 AND ${allowed})`,
		).bind(session, member, id),
	]);
	return meta.changes ? (await db.prepare('SELECT status FROM rsvps WHERE id = ?').bind(id).first()).status : '';
}

/* Take players out. Someone who was In is late once the RSVP date, if there is one, has passed. Nobody is late without a cost,
   so adding one later doesn't charge people who weren't warned. Returns how many people left. It counts the rows it gets back, since D1's own count includes what triggers change. */
async function leave(db, session, which, value) {
	const { results } = await db.prepare(
		`UPDATE rsvps SET late = CASE status WHEN 'in' THEN ?1 ELSE late END, released = CASE status WHEN 'in' THEN '' ELSE released END, status = 'out'
		WHERE session_id = ?2 AND ${which} = ?3 AND status <> 'out' RETURNING id`,
	).bind(session.rate_cents !== null && session.by && today() > session.by ? 1 : 0, session.id, value).all();
	return results.length;
}
const withGuests = n => (n > 2 ? ' with their guests' : n > 1 ? ' with their guest' : '');

/* Answer In or Out, or clear the answer with ''. A late dropout stays out, so clearing never hides a share they owe. */
export async function rsvp(db, who, { session, answer }) {
	needName(who);
	if (!['in', 'out', ''].includes(answer)) throw new Oops(400, 'Answer In or Out');
	const s = await openSession(db, who, session), { me } = who;
	if (answer === 'in') {
		const status = await enter(db, s.id, me.id);
		if (status) await log(db, s.id, `${me.name} ${status === 'in' ? 'is in' : 'went to pending'}`);
		return;
	}
	let left = await leave(db, s, 'member_id', me.id);
	if (!answer) {
		const { meta } = await db.prepare("DELETE FROM rsvps WHERE session_id = ? AND member_id = ? AND guest = 0 AND status = 'out' AND late = 0").bind(s.id, me.id).run();
		if (meta.changes) return void (await log(db, s.id, `${me.name} cleared their RSVP${withGuests(left)}`));
	}
	// Someone who never signed up can still say they are out
	if (!left && answer) left = (await db.prepare("INSERT OR IGNORE INTO rsvps (id, session_id, member_id, status) VALUES (?, ?, ?, 'out')").bind(crypto.randomUUID(), s.id, me.id).run()).meta.changes;
	if (left) await log(db, s.id, `${me.name} is out${withGuests(left)}`);
}

/* Add another member, or someone new to the group. Returns their status. */
export async function addPlayer(db, who, { session, guest, member, name }) {
	const organiser = needName(who), s = await openSession(db, who, session, organiser);
	// A page opened before guests were taken out can still ask for one
	if (guest) throw new Oops(400, 'Add each player by name');
	if (name !== undefined) member = (await addMember(db, who, name)).id;
	const player = await db.prepare('SELECT id, name FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(member), who.group).first();
	if (!player) throw new Oops(404, 'That name is no longer listed');
	const status = await enter(db, s.id, player.id);
	if (!status) throw new Oops(409, `${player.name} is already signed up`);
	await log(db, s.id, `${who.me.name} added ${player.name}${status === 'pending' ? ' to pending' : ''}`);
	return status;
}

const find = async (db, who, id) => {
	const p = await db.prepare(
		`SELECT r.id, r.session_id, r.member_id, r.guest, r.status, m.name FROM rsvps r JOIN members m ON m.id = r.member_id JOIN sessions s ON s.id = r.session_id WHERE r.id = ? AND s.group_id = ? AND r.status <> 'out'`,
	).bind(String(id), who.group).first();
	if (!p) throw new Oops(404, 'That player is no longer listed');
	return p;
};

/* Organisers can remove anyone. Guests can't be added any more, but older sessions can have them.
   Members can remove their own guests, and a guest leaves with their host. */
export async function removePlayer(db, who, { rsvp: id }) {
	const organiser = needName(who), p = await find(db, who, id);
	if (!organiser && !(p.guest && p.member_id === who.me.id)) throw new Oops(403, 'Only organisers can do that');
	const s = await openSession(db, who, p.session_id, organiser), left = await (p.guest ? leave(db, s, 'id', p.id) : leave(db, s, 'member_id', p.member_id));
	if (left) await log(db, p.session_id, `${who.me.name} removed ${p.guest && p.member_id === who.me.id ? 'a guest' : called(p)}${withGuests(left)}`);
}

/* Move a pending player In, if there is a spot. They join the end of the player list. */
export async function approve(db, who, { rsvp: id }) {
	const p = await find(db, who, id);
	if (p.status !== 'pending') throw new Oops(409, `${called(p)} is already in`);
	await openSession(db, who, p.session_id, true);
	const [, { meta }] = await db.batch([
		fillSpot(db, p.session_id, `${SPOT} AND EXISTS (SELECT 1 FROM rsvps WHERE id = ?2 AND status = 'pending' AND NOT (${OWES}))`, p.id),
		db.prepare(`UPDATE rsvps SET status = 'in', late = 0, released = '', seq = (SELECT MAX(seq) + 1 FROM rsvps)
		WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM sessions s WHERE s.id = rsvps.session_id AND ${SPOT})`).bind(p.id),
	]);
	if (!meta.changes) throw new Oops(409, 'There are no spots left');
	await log(db, p.session_id, `${who.me.name} approved ${called(p)}`);
}

/* Let a late dropout off their share, or undo that */
export async function waive(db, who, { rsvp: id, waive: off }) {
	const p = await db.prepare('SELECT r.id, r.session_id, r.guest, m.name FROM rsvps r JOIN members m ON m.id = r.member_id JOIN sessions s ON s.id = r.session_id WHERE r.id = ? AND s.group_id = ?').bind(String(id), who.group).first();
	if (!p) throw new Oops(404, 'That player is no longer listed');
	await openSession(db, who, p.session_id, true);
	const { meta } = await db.prepare(`UPDATE rsvps SET released = ? WHERE id = ? AND status <> 'in' AND late = 1 AND released = ?`)
		.bind(off ? 'waived' : '', p.id, off ? '' : 'waived').run();
	if (!meta.changes) throw new Oops(409, `${called(p)}'s charge has changed`);
	await log(db, p.session_id, `${who.me.name} ${off ? 'waived' : 'restored'} ${called(p)}'s charge`);
}
