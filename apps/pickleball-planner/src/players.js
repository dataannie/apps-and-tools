import { Oops } from './http.js';
import { isPast } from '../public/dates.js';

const SPOT = "(SELECT COUNT(*) FROM rsvps WHERE session_id = s.id AND status = 'in') < s.player_limit";

const log = (db, session, text) => db.prepare('INSERT INTO changes (session_id, description) VALUES (?, ?)').bind(session, text).run();

/* A session whose players can still change */
async function openSession(db, id) {
	const s = await db.prepare("SELECT id, starts_at AS start, hours, finalised FROM sessions WHERE id = ? AND status = 'on'").bind(String(id)).first();
	if (!s) throw new Oops(404, 'That session is no longer listed');
	if (s.finalised) throw new Oops(409, 'The cost has been finalised');
	return s;
}

/* Answer In or Out. In takes a spot if there is one and nobody is waiting. Otherwise it goes to Pending. */
export async function rsvp(db, who, { session, answer }) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	if (answer !== 'in' && answer !== 'out') throw new Oops(400, 'Answer In or Out');
	const s = await openSession(db, session), { me } = who;
	if (isPast(s)) throw new Oops(409, 'That session has finished');
	// The limit is checked in the same write, so two people can't both take the last spot.
	// A new answer replaces the old one and joins the end of the order. The same answer again keeps its place.
	const status = answer === 'out' ? "'out'"
		: `CASE WHEN ${SPOT} AND NOT EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND status = 'pending') THEN 'in' ELSE 'pending' END`;
	const { meta } = await db.prepare(
		`INSERT OR REPLACE INTO rsvps (id, session_id, member_id, status) SELECT ?1, s.id, ?2, ${status} FROM sessions s
		WHERE s.id = ?3 AND NOT EXISTS (SELECT 1 FROM rsvps WHERE session_id = s.id AND member_id = ?2 AND guest = 0
			AND status ${answer === 'out' ? "= 'out'" : "IN ('in', 'pending')"})`,
	).bind(crypto.randomUUID(), me.id, s.id).run();
	if (!meta.changes) return;
	const now = await db.prepare('SELECT status FROM rsvps WHERE session_id = ? AND member_id = ? AND guest = 0').bind(s.id, me.id).first();
	await log(db, s.id, `${me.name} ${{ in: 'is in', pending: 'went to pending', out: 'is out' }[now.status]}`);
}

/* Move a pending player In, if there is a spot. They join the end of the player list. */
export async function approve(db, who, { rsvp: id }) {
	const player = await db.prepare(
		"SELECT r.session_id, m.name FROM rsvps r JOIN members m ON m.id = r.member_id WHERE r.id = ? AND r.status = 'pending'",
	).bind(String(id)).first();
	if (!player) throw new Oops(404, 'That player is no longer pending');
	await openSession(db, player.session_id);
	const { meta } = await db.prepare(
		`UPDATE rsvps SET status = 'in', seq = (SELECT MAX(seq) + 1 FROM rsvps)
		WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM sessions s WHERE s.id = rsvps.session_id AND ${SPOT})`,
	).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'There are no spots left');
	await log(db, player.session_id, `${who.me.name} approved ${player.name}`);
}
