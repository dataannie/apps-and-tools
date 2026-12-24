import { Oops, number } from './http.js';
import { isDate, isTime, now, today } from '../public/dates.js';

/* Every session, soonest first. Prices are in dollars here and in cents in the database. */
export async function sessions(db) {
	const { results } = await db.prepare(
		`SELECT s.*, v.name, v.address FROM sessions s JOIN venues v ON v.id = s.venue_id WHERE s.status = 'on' ORDER BY s.starts_at`,
	).all();
	return results.map(s => ({
		id: s.id, start: s.starts_at, hours: s.hours, courts: s.courts, limit: s.player_limit, rate: s.rate_cents / 100,
		notice: s.notice_hours, by: s.rsvp_by, finalised: !!s.finalised, venue: { id: s.venue_id, name: s.name, address: s.address },
	}));
}

const whole = (value, max) => {
	const n = number(value, max);
	return Number.isInteger(n) && n >= 1 ? n : null;
};

/* Create a session, or change the one with this id. Returns its id.
   The price and notice are kept with the session, so later changes to the venue don't affect it. */
export async function saveSession(db, who, body) {
	const { start, by } = body, courts = whole(body.courts, 20), hours = number(body.hours, 12), limit = whole(body.limit, 200), rate = number(body.rate, 1000);
	const old = body.id ? await db.prepare("SELECT * FROM sessions WHERE id = ? AND status = 'on'").bind(String(body.id)).first() : null;
	if (body.id && !old) throw new Oops(404, 'That session is no longer listed');
	if (!isTime(start) || (start !== old?.starts_at && start < now())) throw new Oops(400, 'Pick a future time');
	const venue = await db.prepare('SELECT id, notice_hours FROM venues WHERE id = ? AND (archived = 0 OR id = ?)').bind(String(body.venue), old?.venue_id ?? '').first();
	if (!venue) throw new Oops(400, 'Choose a venue');
	if (courts === null) throw new Oops(400, 'Courts must be between 1 and 20');
	if (hours === null || hours < 2) throw new Oops(400, 'Hours must be between 2 and 12');
	if (limit === null) throw new Oops(400, 'The limit must be a whole number from 1 to 200');
	if (rate === null) throw new Oops(400, 'Add the price per court hour, up to $1000');
	if (!isDate(by) || (by !== old?.rsvp_by && by < today())) throw new Oops(400, 'Pick an RSVP by date');
	if (by > start.slice(0, 10)) throw new Oops(400, 'The RSVP date must be on or before the session day');

	const id = old?.id ?? crypto.randomUUID(), notice = venue.id === old?.venue_id ? old.notice_hours : venue.notice_hours;
	const details = [venue.id, start, hours, courts, limit, Math.round(rate * 100), notice, by, id];
	// The cost check is part of the write, in case another organiser finalises it at the same moment
	const [{ meta }] = await db.batch([
		db.prepare(old
			? `UPDATE sessions SET venue_id = ?, starts_at = ?, hours = ?, courts = ?, player_limit = ?, rate_cents = ?, notice_hours = ?, rsvp_by = ?
				WHERE id = ? AND status = 'on' AND finalised = 0`
			: `INSERT INTO sessions (venue_id, starts_at, hours, courts, player_limit, rate_cents, notice_hours, rsvp_by, id, status)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'on')`).bind(...details),
		db.prepare("INSERT INTO changes (session_id, description) SELECT id, ? FROM sessions WHERE id = ? AND status = 'on' AND finalised = 0")
			.bind(`${who.me.name} ${old ? 'edited' : 'created'} the session`, id),
	]);
	if (!meta.changes) throw new Oops(409, 'Reopen the cost to edit this session');
	return id;
}
