import { Oops } from './http.js';
import { balances, payments } from '../public/balances.js';
import { lastConversion, mustBeUnlocked } from './convert.js';
import { touch } from './status.js';

export const settledRead = (db, groupId) => db.prepare(
	'SELECT id, from_member AS "from", to_member AS "to", currency, amount, created_by AS createdBy, created_at AS at FROM settled WHERE group_id = ? ORDER BY created_at DESC, id',
).bind(groupId);

/* Balances, the payments that would clear them, and the payments already marked settled */
export function owing(expenses, settled, lines = []) {
	const all = balances(expenses, settled, lines);
	return { balances: all, payments: payments(all), settled };
}

const involved = (who, p) => who.organiser || who.id === p.from || who.id === p.to;

/* Mark one of the listed payments as settled. It has to match a payment that is still owed, so nobody can record one that isn't. */
export async function markSettled(db, groupId, who, { from, to, currency, amount }, { expenses, settled, lines }) {
	const p = owing(expenses, settled, lines).payments.find(x => x.from === from && x.to === to && x.currency === currency && x.amount === amount);
	if (!p) throw new Oops(409, 'That payment has changed. Check the list.');
	if (!involved(who, p)) throw new Oops(403, 'Only the people in a payment, or an organiser, can settle it');
	await db.batch([
		db.prepare('INSERT INTO settled (id, group_id, from_member, to_member, currency, amount, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
			.bind(crypto.randomUUID(), groupId, p.from, p.to, p.currency, p.amount, who.id, Date.now()),
		touch(db, groupId),
	]);
}

export async function undoSettled(db, groupId, who, { id }) {
	const [[p], [last]] = (await db.batch([
		db.prepare('SELECT from_member AS "from", to_member AS "to", created_at AS at FROM settled WHERE id = ? AND group_id = ?').bind(String(id), groupId),
		lastConversion(db, groupId),
	])).map(r => r.results);
	if (!p) throw new Oops(404, 'That payment is no longer listed');
	if (!involved(who, p)) throw new Oops(403, 'Only the people in a payment, or an organiser, can undo it');
	mustBeUnlocked(last, p.at);
	await db.batch([db.prepare('DELETE FROM settled WHERE id = ?').bind(String(id)), touch(db, groupId)]);
}
