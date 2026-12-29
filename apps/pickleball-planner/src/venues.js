import { Oops, number } from './http.js';

/* The cancellation notice can be unknown. That is -1 in the venues table, null everywhere else, and blank in a form. */
const UNKNOWN = -1;
export const known = hours => (hours === UNKNOWN ? null : hours);
export const blank = value => value === null || (typeof value === 'string' && !value.trim());

/* Saved venues. Prices are in dollars here and in cents in the database. */
export async function venues(db, who) {
	const { results } = await db.prepare('SELECT id, name, address, rate_cents, notice_hours, booking, racquets, notes FROM venues WHERE group_id = ? AND archived = 0 ORDER BY name COLLATE NOCASE').bind(who.group).all();
	return results.map(v => ({ id: v.id, name: v.name, address: v.address, rate: v.rate_cents / 100, notice: known(v.notice_hours), booking: v.booking, racquets: v.racquets, notes: v.notes }));
}

const text = (value, limit) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '');
/* Notes keep their line breaks */
const lines = (value, limit) => value.trim().replace(/\r\n?/g, '\n').slice(0, limit);
/* A detail the form didn't send, such as from the New session form or a page opened before there were any, is null and stays as it was */
const detail = (value, limit, tidy = text) => (typeof value === 'string' ? tidy(value, limit) : null);

/* Add a venue, or change the one with this id. Returns its id. Sessions keep the price and notice they were created with. */
export async function saveVenue(db, who, body) {
	const name = text(body.name, 60), address = text(body.address, 120), rate = number(body.rate, 1000), notice = blank(body.notice) ? UNKNOWN : number(body.notice, 720);
	if (!name || !address) throw new Oops(400, 'Add a venue name and address');
	if (rate === null) throw new Oops(400, 'Add the price per court hour, up to $1000');
	if (notice === null) throw new Oops(400, 'Notice can be up to 720 hours');
	const cents = Math.round(rate * 100), details = [detail(body.booking, 300), detail(body.racquets, 120), detail(body.notes, 1000, lines)];
	if (!body.id) {
		const id = crypto.randomUUID();
		await db.prepare('INSERT INTO venues (id, name, address, rate_cents, notice_hours, booking, racquets, notes, group_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.bind(id, name, address, cents, notice, ...details.map(d => d ?? ''), who.group).run();
		return id;
	}
	const { meta } = await db.prepare('UPDATE venues SET name = ?, address = ?, rate_cents = ?, notice_hours = ?, booking = COALESCE(?, booking), racquets = COALESCE(?, racquets), notes = COALESCE(?, notes) WHERE id = ? AND group_id = ? AND archived = 0')
		.bind(name, address, cents, notice, ...details, String(body.id), who.group).run();
	if (!meta.changes) throw new Oops(404, 'That venue is no longer listed');
	return String(body.id);
}

export async function archiveVenue(db, who, { id }) {
	const { meta } = await db.prepare('UPDATE venues SET archived = 1 WHERE id = ?1 AND group_id = ?2 AND archived = 0 AND (SELECT COUNT(*) FROM venues WHERE group_id = ?2 AND archived = 0) > 1')
		.bind(String(id), who.group).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one venue');
}
