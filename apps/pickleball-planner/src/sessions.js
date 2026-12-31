import { Oops, number } from './http.js';
import { log } from './players.js';
import { blank, known } from './venues.js';
import { FROM, from } from './kept.js';
import { isDate, isTime, oldest, today } from '../public/dates.js';

/* Every session in the group, soonest first. Prices are in dollars here and in cents in the database. No player limit is null, and so is no cost.
   Only organisers get the latest changes to each one. kept leaves out the ones the page has. */
export async function sessions(db, who, kept) {
	const organiser = who.role === 'organiser', wanted = `s.group_id = ? AND s.status IN ('on', 'cancelled') AND s.starts_at >= ${FROM}`, values = [who.group, ...from(who, kept)];
	const [{ results }, { results: rsvps }, { results: changes }] = await Promise.all([
		db.prepare(
			`SELECT s.*, v.name, v.address FROM sessions s JOIN venues v ON v.id = s.venue_id WHERE ${wanted} ORDER BY s.starts_at`,
		).bind(...values).all(),
		db.prepare(
			`SELECT r.id AS rsvp, r.session_id, r.status, r.guest, r.late, r.released, r.paid, m.id, m.name
			FROM sessions s CROSS JOIN rsvps r ON r.session_id = s.id JOIN members m ON m.id = r.member_id WHERE ${wanted} ORDER BY r.seq`,
		).bind(...values).all(),
		organiser ? db.prepare(
			`SELECT c.session_id, c.description FROM sessions s CROSS JOIN changes c ON c.seq IN (SELECT seq FROM changes WHERE session_id = s.id ORDER BY seq DESC LIMIT 5)
			WHERE ${wanted} ORDER BY c.seq DESC`,
		).bind(...values).all() : {},
	]);
	const list = (s, shown) => rsvps.filter(r => r.session_id === s.id && shown(r)).map(({ rsvp, id, name, guest, late, released }) => ({ rsvp, id, name, guest: !!guest, ...(late && { released }) }));
	return results.map(s => ({
		id: s.id, start: s.starts_at, hours: s.hours, courts: s.courts, limit: s.player_limit, rate: s.rate_cents === null ? null : s.rate_cents / 100, perPlayer: !!s.per_player,
		notice: s.notice_hours, by: s.rsvp_by ?? '', finalised: !!s.finalised, cancelled: s.status === 'cancelled', reason: s.cancel_reason, venue: { id: s.venue_id, name: s.name, address: s.address },
		players: list(s, r => r.status === 'in'), pending: list(s, r => r.status === 'pending'),
		out: list(s, r => r.status === 'out' && !r.late && !r.guest),
		paid: [...new Set(rsvps.filter(r => r.session_id === s.id && r.paid).map(r => r.id))],
		// Dropped out after RSVPs closed. released says why they no longer owe: filled, court or waived.
		late: list(s, r => r.status !== 'in' && r.late),
		...(organiser && { changes: changes.filter(c => c.session_id === s.id).map(c => c.description) }),
	}));
}

const whole = (value, max) => {
	const n = number(value, max);
	return Number.isInteger(n) && n >= 1 ? n : null;
};

/* Create a session, or change the one with this id. Returns its id. Whoever creates a session is In, unless they aren't a player.
   With time, the id is a vote's and this locks in that time. The price and notice are kept with the session, so later changes to the venue don't affect it. */
export async function saveSession(db, who, body) {
	const { start } = body, by = body.by || null, courts = whole(body.courts, 20), hours = number(body.hours, 12), limit = blank(body.limit) ? null : whole(body.limit, 200), rate = blank(body.rate) ? null : number(body.rate, 1000);
	const status = body.time ? 'vote' : 'on';
	const old = body.id ? await db.prepare('SELECT * FROM sessions WHERE id = ? AND group_id = ? AND status = ?').bind(String(body.id), who.group, status).first() : null;
	if (body.id && !old) throw new Oops(404, body.time ? 'That vote is no longer open' : 'That session is no longer listed');
	const time = body.time ? await db.prepare('SELECT venue_id FROM time_options WHERE id = ? AND session_id = ?').bind(String(body.time), old?.id ?? '').first() : null;
	if (body.time && !time) throw new Oops(404, 'That time is no longer offered');
	if (!isTime(start)) throw new Oops(400, 'Pick a date and time');
	if (start !== old?.starts_at && start < oldest()) throw new Oops(400, 'That date is more than 6 months ago');
	const venue = await db.prepare('SELECT id, notice_hours FROM venues WHERE id = ? AND group_id = ? AND (archived = 0 OR id = ?)').bind(String(body.venue), who.group, (time ?? old)?.venue_id ?? '').first();
	if (!venue) throw new Oops(400, 'Choose a venue');
	if (courts === null) throw new Oops(400, 'Courts must be 1 to 20');
	if (hours === null || hours < 2) throw new Oops(400, 'Hours must be 2 to 12');
	if (limit === null && !blank(body.limit)) throw new Oops(400, 'The limit must be 1 to 200');
	if (rate === null && !blank(body.rate)) throw new Oops(400, 'The cost must be $0 to $1000');
	if (by && (!isDate(by) || (by !== old?.rsvp_by && by < today()))) throw new Oops(400, 'Pick a future RSVP by date');
	if (by && by > start.slice(0, 10)) throw new Oops(400, "The RSVP date can't be after the session");

	const id = old?.id ?? crypto.randomUUID(), notice = !body.time && venue.id === old?.venue_id ? old.notice_hours : known(venue.notice_hours);
	// A page opened before there was a price per player doesn't send this
	const perPlayer = body.perPlayer ?? old?.per_player;
	const details = [venue.id, start, hours, courts, limit, rate === null ? null : Math.round(rate * 100), rate !== null && perPlayer ? 1 : 0, notice, by, id];
	if (!old) {
		await db.batch([
			db.prepare(`INSERT INTO sessions (venue_id, starts_at, hours, courts, player_limit, rate_cents, per_player, notice_hours, rsvp_by, id, status, group_id)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'on', ?)`).bind(...details, who.group),
			db.prepare('INSERT INTO changes (session_id, description) VALUES (?, ?)').bind(id, `${who.me.name} created the session`),
			db.prepare("INSERT INTO rsvps (id, session_id, member_id, status) VALUES (?, ?, ?, 'in')").bind(crypto.randomUUID(), id, who.me.id),
		]);
		return id;
	}
	// Cutting a court can let late dropouts off
	const letOff = courts < old.courts && Array.isArray(body.release) ? body.release.map(String) : [];
	// The checks are part of each write, in case another organiser locks in a time or finalises the cost at the same moment
	const OPEN = `id = ? AND status = '${status}' AND finalised = 0`;
	const [{ meta }] = await db.batch([
		db.prepare(`INSERT INTO changes (session_id, description) SELECT id, ? FROM sessions WHERE ${OPEN}`)
			.bind(`${who.me.name} ${body.time ? 'locked in the time' : 'edited the session'}`, id),
		...letOff.map(player => db.prepare(`UPDATE rsvps SET released = 'court' WHERE id = ? AND session_id IN (SELECT id FROM sessions WHERE ${OPEN})
			AND status <> 'in' AND late = 1 AND released = ''`).bind(player, id)),
		...(body.time ? [playersFromVotes(db, String(body.time), limit, id, OPEN)] : []),
		db.prepare(`UPDATE sessions SET venue_id = ?, starts_at = ?, hours = ?, courts = ?, player_limit = ?, rate_cents = ?, per_player = ?, notice_hours = ?, rsvp_by = ?, status = 'on'
			WHERE ${OPEN}`).bind(...details),
		db.prepare('UPDATE hosted SET starts_at = (SELECT starts_at FROM sessions WHERE id = ?1) WHERE session_id = ?1').bind(id),
		db.prepare("DELETE FROM time_options WHERE session_id IN (SELECT id FROM sessions WHERE id = ? AND status = 'on')").bind(id),
	]);
	if (!meta.changes) throw new Oops(409, body.time ? 'That vote is no longer open' : 'Reopen the cost first');
	return id;
}

/* Yes voters are In by the order they voted, up to the limit if there is one. The rest are Pending. */
const playersFromVotes = (db, time, limit, id, OPEN) => db.prepare(
	`INSERT INTO rsvps (id, session_id, member_id, status)
	SELECT lower(hex(randomblob(16))), (SELECT id FROM sessions WHERE ${OPEN}), member_id, CASE WHEN place <= COALESCE(?, 1e9) THEN 'in' ELSE 'pending' END
	FROM (SELECT v.member_id, ROW_NUMBER() OVER (ORDER BY v.seq) AS place FROM votes v JOIN members m ON m.id = v.member_id AND m.removed = 0
		WHERE v.option_id = ? AND v.answer = 'yes') WHERE EXISTS (SELECT 1 FROM sessions WHERE ${OPEN}) ORDER BY place`,
).bind(id, limit, time, id);

/* Cancel a session, and keep it so it can be restored. Nobody owes anything unless split is set, which finalises the cost. */
export async function cancelSession(db, who, { session, reason, split }) {
	const id = String(session), why = typeof reason === 'string' ? reason.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
	const { meta } = await db.prepare(`UPDATE sessions SET status = 'cancelled', cancel_reason = ?1,
		finalised = ?2 AND rate_cents IS NOT NULL AND EXISTS (SELECT 1 FROM rsvps WHERE session_id = ?3 AND (status = 'in' OR (late = 1 AND released = '')))
		WHERE id = ?3 AND group_id = ?4 AND status = 'on' AND finalised = 0`).bind(why, split ? 1 : 0, id, who.group).run();
	if (!meta.changes) throw new Oops(409, "That session can't be cancelled now");
	await log(db, id, `${who.me.name} cancelled the session`);
}

export async function restoreSession(db, who, { session }) {
	const id = String(session);
	const { meta } = await db.prepare("UPDATE sessions SET status = 'on', cancel_reason = '', finalised = 0 WHERE id = ? AND group_id = ? AND status = 'cancelled'").bind(id, who.group).run();
	if (!meta.changes) throw new Oops(409, 'That session is already on');
	await log(db, id, `${who.me.name} restored the session`);
}

/* Delete a session for good. Its players and changes go with it. */
export async function deleteSession(db, who, { session }) {
	const { meta } = await db.prepare("DELETE FROM sessions WHERE id = ? AND group_id = ? AND status <> 'vote'").bind(String(session), who.group).run();
	if (!meta.changes) throw new Oops(404, 'That session is no longer listed');
}
