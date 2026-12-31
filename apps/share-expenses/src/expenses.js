import { Oops } from './http.js';
import { CATEGORIES } from '../public/categories.js';
import { shares } from './split.js';
import { CURRENCIES, digits } from '../public/money.js';
import { currenciesOf } from './groups.js';
import { clearDone, touch } from './status.js';
import { lastConversion, mustBeUnlocked } from './convert.js';

const MAX = 1e12;

/* Every expense in the group, newest first, with who shares it. The two reads go out together, and the rows are put together by shapeExpenses. */
export const expenseReads = (db, groupId) => [
	db.prepare(
		'SELECT id, title, category, date, paid_by AS paidBy, created_by AS createdBy, amount, currency, bucket, bucket_amount AS bucketAmount, rate, created_at AS at FROM expenses WHERE group_id = ? ORDER BY date DESC, created_at DESC, id',
	).bind(groupId),
	db.prepare(
		'SELECT s.expense_id AS expense, s.member_id AS member, s.amount FROM shares s JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = ? ORDER BY s.rowid',
	).bind(groupId),
];

export function shapeExpenses(rows, all) {
	const by = new Map();
	for (const { expense, member, amount } of all) (by.get(expense) ?? by.set(expense, []).get(expense)).push({ member, amount });
	return rows.map(e => ({ ...e, shares: by.get(e.id) ?? [] }));
}

/* What currency an expense is in and what the balances count it as. A foreign expense is either kept in its own
   currency or converted, with the home amount typed or suggested by the phone. */
function money(home, { amount, currency = home, convert, homeAmount }) {
	if (!CURRENCIES.includes(currency)) throw new Oops(400, 'Pick a currency');
	if (currency === home) return { currency, bucket: home, bucketAmount: amount, rate: null };
	if (!convert) return { currency, bucket: currency, bucketAmount: amount, rate: null };
	if (!Number.isSafeInteger(homeAmount) || homeAmount < 1 || homeAmount > MAX) throw new Oops(400, `Enter the amount in ${home}`);
	return { currency, bucket: home, bucketAmount: homeAmount, rate: homeAmount / 10 ** digits(home) / (amount / 10 ** digits(currency)) };
}

const validDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().startsWith(d);

/* Add an expense, or change one if it has an id. Only whoever added it, or an organiser, can change it. */
export async function saveExpense(db, groupId, who, body) {
	// A new expense carries a key from the phone. Sending the same key again, from a double tap or a retry, changes nothing.
	const key = !body.id && typeof body.key === 'string' && /^[\w-]{8,64}$/.test(body.key) ? body.key : null;
	// Everything the checks need is read in one trip, including the expense being changed and the newest conversion
	const [[group], memberRows, [seen], [old], [last]] = (await db.batch([
		db.prepare('SELECT currency, currencies FROM groups WHERE id = ?').bind(groupId),
		db.prepare('SELECT id FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE').bind(groupId),
		db.prepare('SELECT group_id FROM expenses WHERE id = ?').bind(key ?? ''),
		db.prepare('SELECT currency, created_by, created_at AS at FROM expenses WHERE id = ? AND group_id = ?').bind(String(body.id ?? ''), groupId),
		lastConversion(db, groupId),
	])).map(r => r.results);
	const members = memberRows.map(m => m.id);
	const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
	if (!title) throw new Oops(400, 'Add a title');
	if (title.length > 40) throw new Oops(400, 'Use 40 characters or fewer');
	if (!CATEGORIES.includes(body.category)) throw new Oops(400, 'Pick a category');
	if (!validDate(body.date)) throw new Oops(400, 'Pick a date');
	if (!Number.isSafeInteger(body.amount) || body.amount < 1 || body.amount > MAX) throw new Oops(400, 'Enter an amount');
	if (!members.includes(body.paidBy)) throw new Oops(400, 'Pick who paid');
	const { currency, bucket, bucketAmount, rate } = money(group.currency, body);
	// Members pick from the group's currencies. An old expense can keep one that was later removed.
	if (!currenciesOf(group).includes(currency) && !(body.id && old?.currency === currency)) throw new Oops(400, 'Pick a currency');
	const split = shares(bucketAmount, body.split, members);
	let id = body.id;
	if (seen) { if (seen.group_id !== groupId) throw new Oops(409, 'Try again'); return key; }
	if (id) {
		if (!old) throw new Oops(404, 'That expense is no longer listed');
		if (old.created_by !== who.id && !who.organiser) throw new Oops(403, 'Only whoever added it, or an organiser, can change it');
		mustBeUnlocked(last, old.at);
	}
	const make = id ? [
		db.prepare('UPDATE expenses SET title = ?, category = ?, date = ?, paid_by = ?, amount = ?, currency = ?, bucket = ?, bucket_amount = ?, rate = ? WHERE id = ?')
			.bind(title, body.category, body.date, body.paidBy, body.amount, currency, bucket, bucketAmount, rate, id),
		db.prepare('DELETE FROM shares WHERE expense_id = ?').bind(id),
	] : [
		db.prepare('INSERT INTO expenses (id, group_id, title, category, date, paid_by, created_by, amount, currency, bucket, bucket_amount, rate, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.bind((id = key ?? crypto.randomUUID()), groupId, title, body.category, body.date, body.paidBy, who.id, body.amount, currency, bucket, bucketAmount, rate, Date.now()),
	];
	// Changing an expense means everyone has to check again, so the done marks clear in the same batch
	await db.batch([...make, ...split.map(s => db.prepare('INSERT INTO shares (expense_id, member_id, amount) VALUES (?, ?, ?)').bind(id, s.member, s.amount)), clearDone(db, groupId, who), touch(db, groupId)]);
	return id;
}

export async function deleteExpense(db, groupId, who, { id }) {
	const [[old], [last]] = (await db.batch([
		db.prepare('SELECT created_by, created_at AS at FROM expenses WHERE id = ? AND group_id = ?').bind(String(id), groupId),
		lastConversion(db, groupId),
	])).map(r => r.results);
	if (!old) throw new Oops(404, 'That expense is no longer listed');
	if (old.created_by !== who.id && !who.organiser) throw new Oops(403, 'Only whoever added it, or an organiser, can delete it');
	mustBeUnlocked(last, old.at);
	await db.batch([db.prepare('DELETE FROM expenses WHERE id = ?').bind(String(id)), clearDone(db, groupId, who), touch(db, groupId)]);
}

export const hasExpensesRead = (db, memberId) => db.prepare(
	'SELECT 1 AS used FROM expenses WHERE paid_by = ?1 OR created_by = ?1 UNION SELECT 1 FROM shares WHERE member_id = ?1 UNION SELECT 1 FROM settled WHERE from_member = ?1 OR to_member = ?1 UNION SELECT 1 FROM conversion_lines WHERE member_id = ?1 UNION SELECT 1 FROM conversions WHERE created_by = ?1',
).bind(memberId);
export const hasExpenses = async (db, memberId) => !!(await hasExpensesRead(db, memberId).first());
