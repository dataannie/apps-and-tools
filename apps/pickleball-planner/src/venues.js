import { Oops, number } from './http.js';

/* The cancellation notice can be unknown. That is -1 in the venues table, null everywhere else, and blank in a form. */
const UNKNOWN = -1;
export const known = hours => (hours === UNKNOWN ? null : hours);
export const blank = value => value === null || (typeof value === 'string' && !value.trim());

/* Saved venues. Prices are in dollars here and in cents in the database. */
export async function venues(db, who) {
	const { results } = await db.prepare('SELECT id, name, address, rate_cents, notice_hours FROM venues WHERE group_id = ? AND archived = 0 ORDER BY name COLLATE NOCASE').bind(who.group).all();
	return results.map(v => ({ id: v.id, name: v.name, address: v.address, rate: v.rate_cents / 100, notice: known(v.notice_hours) }));
}

const text = (value, limit) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '');

/* Add a venue, or change the one with this id. Returns its id. Sessions keep the price and notice they were created with. */
export async function saveVenue(db, who, body) {
	const name = text(body.name, 60), address = text(body.address, 120), rate = number(body.rate, 1000), notice = blank(body.notice) ? UNKNOWN : number(body.notice, 720);
	if (!name || !address) throw new Oops(400, 'Add a venue name and address');
	if (rate === null) throw new Oops(400, 'Add the price per court hour, up to $1000');
	if (notice === null) throw new Oops(400, 'Notice can be up to 720 hours');
	const cents = Math.round(rate * 100);
	if (!body.id) {
		const id = crypto.randomUUID();
		await db.prepare('INSERT INTO venues (id, name, address, rate_cents, notice_hours, group_id) VALUES (?, ?, ?, ?, ?, ?)')
			.bind(id, name, address, cents, notice, who.group).run();
		return id;
	}
	const { meta } = await db.prepare('UPDATE venues SET name = ?, address = ?, rate_cents = ?, notice_hours = ? WHERE id = ? AND group_id = ? AND archived = 0')
		.bind(name, address, cents, notice, String(body.id), who.group).run();
	if (!meta.changes) throw new Oops(404, 'That venue is no longer listed');
	return String(body.id);
}

export async function archiveVenue(db, who, { id }) {
	const { meta } = await db.prepare('UPDATE venues SET archived = 1 WHERE id = ?1 AND group_id = ?2 AND archived = 0 AND (SELECT COUNT(*) FROM venues WHERE group_id = ?2 AND archived = 0) > 1')
		.bind(String(id), who.group).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one venue');
}
