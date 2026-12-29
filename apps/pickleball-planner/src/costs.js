import { Oops } from './http.js';
import { closed } from '../public/costs.js';

const OWES = "(status = 'in' OR (late = 1 AND released = ''))";

const find = async (db, who, id) => {
	const s = await db.prepare("SELECT id, status, starts_at AS start, hours, rsvp_by AS \"by\", finalised, rate_cents FROM sessions WHERE id = ? AND group_id = ? AND status <> 'vote'").bind(String(id), who.group).first();
	if (!s) throw new Oops(404, 'That session is no longer listed');
	return s;
};

/* Fix the cost so people can pay, or reopen it to make changes */
export async function finalise(db, who, { session, finalised }) {
	const s = await find(db, who, session), on = finalised ? 1 : 0;
	if (s.finalised === on) return;
	if (on && (s.status !== 'on' || !closed(s))) throw new Oops(409, s.by ? 'Finalise after RSVPs close' : 'Finalise after the session');
	if (on && s.rate_cents === null) throw new Oops(409, 'This session has no cost');
	const [{ meta }] = await db.batch([
		db.prepare(`UPDATE sessions SET finalised = ?1 WHERE id = ?2 AND (?1 = 0 OR rate_cents IS NOT NULL AND EXISTS (SELECT 1 FROM rsvps WHERE session_id = ?2 AND ${OWES}))`).bind(on, s.id),
		db.prepare('INSERT INTO changes (session_id, description) SELECT id, ? FROM sessions WHERE id = ? AND finalised = ?')
			.bind(`${who.me.name} ${on ? 'finalised' : 'reopened'} the cost`, s.id, on),
	]);
	if (!meta.changes) throw new Oops(409, 'Nobody to split the cost with');
}

/* Tick off someone who has paid for themselves and their guests, or undo that */
export async function setPaid(db, who, { session, member, paid }) {
	const s = await find(db, who, session);
	const { meta } = await db.prepare(
		`UPDATE rsvps SET paid = ? WHERE session_id = ? AND member_id = ? AND ${OWES} AND EXISTS (SELECT 1 FROM sessions WHERE id = rsvps.session_id AND finalised = 1)`,
	).bind(paid ? 1 : 0, s.id, String(member)).run();
	if (!meta.changes) throw new Oops(409, 'The players or cost have changed');
}
