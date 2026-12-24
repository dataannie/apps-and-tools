import { Oops } from './http.js';

/* Saved venues. Prices are in dollars here and in cents in the database. */
export async function venues(db) {
	const { results } = await db.prepare('SELECT id, name, address, rate_cents, notice_hours FROM venues WHERE archived = 0 ORDER BY name COLLATE NOCASE').all();
	return results.map(v => ({ id: v.id, name: v.name, address: v.address, rate: v.rate_cents / 100, notice: v.notice_hours }));
}

const text = (value, limit) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '');

/* A number from a form box, or null if it is empty, not a number or outside the limits */
function number(value, max) {
	const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
	return n >= 0 && n <= max ? n : null;
}

/* Add a venue, or change the one with this id. Sessions keep the price and notice they were created with. */
export async function saveVenue(db, body) {
	const name = text(body.name, 60), address = text(body.address, 120), rate = number(body.rate, 1000), notice = number(body.notice, 720);
	if (!name || !address) throw new Oops(400, 'Add a venue name and address');
	if (rate === null) throw new Oops(400, 'Add the price per court hour, up to $1000');
	if (notice === null) throw new Oops(400, 'Add the cancellation notice, up to 720 hours');
	const cents = Math.round(rate * 100);
	if (!body.id) {
		await db.prepare('INSERT INTO venues (id, name, address, rate_cents, notice_hours) VALUES (?, ?, ?, ?, ?)')
			.bind(crypto.randomUUID(), name, address, cents, notice).run();
		return;
	}
	const { meta } = await db.prepare('UPDATE venues SET name = ?, address = ?, rate_cents = ?, notice_hours = ? WHERE id = ? AND archived = 0')
		.bind(name, address, cents, notice, String(body.id)).run();
	if (!meta.changes) throw new Oops(404, 'That venue is no longer listed');
}

export async function archiveVenue(db, { id }) {
	const { meta } = await db.prepare('UPDATE venues SET archived = 1 WHERE id = ? AND archived = 0 AND (SELECT COUNT(*) FROM venues WHERE archived = 0) > 1')
		.bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one venue');
}
