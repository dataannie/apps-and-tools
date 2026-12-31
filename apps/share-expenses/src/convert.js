import { Oops } from './http.js';
import { needOrganiser } from './auth.js';
import { digits } from '../public/money.js';
import { balances } from '../public/balances.js';
import { currenciesOf } from './groups.js';
import { touch } from './status.js';

/* Convert all: an organiser moves every balance that isn't in one currency into it, at rates they confirm.
   The conversion is a record of its own. Expenses and payments are never rewritten, so undoing it only removes the record. */

/* Every conversion in the group, oldest first, with the lines that move each person's balance */
export const conversionReads = (db, groupId) => [
	db.prepare('SELECT id, currency, rates, created_by AS createdBy, created_at AS at FROM conversions WHERE group_id = ? ORDER BY created_at, rowid').bind(groupId),
	db.prepare(
		'SELECT l.conversion_id AS conversion, l.member_id AS member, l.currency, l.amount, l.to_amount AS toAmount FROM conversion_lines l JOIN conversions c ON c.id = l.conversion_id WHERE c.group_id = ? ORDER BY l.rowid',
	).bind(groupId),
];

export function shapeConversions(rows, all) {
	const by = new Map();
	for (const { conversion, ...l } of all) (by.get(conversion) ?? by.set(conversion, []).get(conversion)).push(l);
	return rows.map(c => ({ ...c, rates: JSON.parse(c.rates), lines: (by.get(c.id) ?? []).map(l => ({ ...l, to: c.currency })) }));
}

export const linesOf = conversions => conversions.flatMap(c => c.lines);

/* Anything entered before the newest conversion was counted in it, so it can't change until the conversion is undone */
export const lastConversion = (db, groupId) => db.prepare('SELECT MAX(created_at) AS at FROM conversions WHERE group_id = ?').bind(groupId);
export function mustBeUnlocked(last, at) {
	if (last?.at != null && at < last.at) throw new Oops(409, 'Undo the conversion first');
}

/* One line per person and currency. Amounts are whole smallest units. rates[cur] is how much of the target one unit of cur is worth.
   Each person's amount is rounded down, then the leftover units go to whoever lost most to rounding, so converted balances still add to zero. */
export function convertLines(all, target, rates) {
	const lines = [], dt = digits(target);
	for (const [cur, by] of Object.entries(all)) {
		if (cur === target) continue;
		const people = Object.entries(by).filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1));
		if (!people.length) continue;
		const rate = rates?.[cur];
		if (typeof rate !== 'number' || !(rate > 0) || !(rate < 1e9)) throw new Oops(400, `Enter the rate for ${cur}`);
		const k = rate * 10 ** (dt - digits(cur));
		const exact = people.map(([, n]) => n * k);
		if (!exact.every(x => Number.isSafeInteger(Math.floor(x)))) throw new Oops(400, `The rate for ${cur} is too large`);
		const down = exact.map(Math.floor);
		let left = -down.reduce((a, b) => a + b, 0);
		if (left < 0 || left > people.length) throw new Oops(400, `The rate for ${cur} doesn't work`);
		exact.map((x, i) => i).sort((a, b) => (exact[b] - down[b]) - (exact[a] - down[a]) || a - b).slice(0, left).forEach(i => down[i]++);
		people.forEach(([member, amount], i) => {
			if (amount || down[i]) lines.push({ member, currency: cur, amount, to: target, toAmount: down[i] });
		});
	}
	return lines;
}

/* seen is the balances the phone showed the rates for. If they have moved since, nothing is converted. */
export async function convertAll(db, groupId, who, { currency, rates, seen }, { expenses, settled, conversions }) {
	needOrganiser(who);
	const group = await db.prepare('SELECT currency, currencies FROM groups WHERE id = ?').bind(groupId).first();
	if (!currenciesOf(group).includes(currency)) throw new Oops(400, 'Pick a currency');
	const now = balances(expenses, settled, linesOf(conversions));
	if (seen !== undefined && JSON.stringify(seen) !== JSON.stringify(now)) throw new Oops(409, 'Balances changed. Try again.');
	const lines = convertLines(now, currency, rates);
	if (!lines.length) throw new Oops(409, 'Nothing to convert');
	const used = Object.fromEntries([...new Set(lines.map(l => l.currency))].map(c => [c, rates[c]]));
	// Strictly after everything entered so far, so "entered before" is just "earlier than"
	const at = Math.max(Date.now(), ...expenses.map(e => e.at + 1), ...settled.map(p => p.at + 1), ...conversions.map(c => c.at + 1));
	const id = crypto.randomUUID();
	await db.batch([
		db.prepare('INSERT INTO conversions (id, group_id, currency, rates, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, groupId, currency, JSON.stringify(used), who.id, at),
		...lines.map(l => db.prepare('INSERT INTO conversion_lines (conversion_id, member_id, currency, amount, to_amount) VALUES (?, ?, ?, ?, ?)').bind(id, l.member, l.currency, l.amount, l.toAmount)),
		touch(db, groupId),
	]);
}

/* Only the newest conversion can be undone, and not once a payment in its currency has been marked since */
export const undoable = (c, conversions, settled) =>
	c.id === conversions.at(-1).id && !settled.some(p => p.at >= c.at && p.currency === c.currency);

export async function undoConversion(db, groupId, who, { id }, { settled, conversions }) {
	needOrganiser(who);
	const c = conversions.find(x => x.id === String(id));
	if (!c) throw new Oops(404, 'That conversion is no longer listed');
	if (c.id !== conversions.at(-1).id) throw new Oops(409, 'Undo the newest conversion first');
	if (!undoable(c, conversions, settled)) throw new Oops(409, 'Undo the payments made since first');
	await db.batch([db.prepare('DELETE FROM conversions WHERE id = ?').bind(c.id), touch(db, groupId)]);
}
