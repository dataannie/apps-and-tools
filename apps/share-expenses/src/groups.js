import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';
import { readBooks } from './books.js';
import { owing } from './settle.js';
import { linesOf, undoable } from './convert.js';
import { statusOf } from './status.js';
import { needOrganiser, needPerson } from './auth.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const cleanName = (name, what = 'name') => {
	const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
	if (!n) throw new Oops(400, `Add a ${what}`);
	if (n.length > 24) throw new Oops(400, 'Use 24 characters or fewer');
	return n;
};

export const DEFAULT_EMOJI = '💸';

/* The icon is a single emoji, which can be made of several parts such as a flag. Nothing else is kept. */
export function cleanEmoji(emoji) {
	if (emoji == null || emoji === '') return DEFAULT_EMOJI;
	const parts = typeof emoji === 'string' ? [...new Intl.Segmenter().segment(emoji.trim())] : [];
	if (parts.length !== 1 || parts[0].segment.length > 32 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}|^[0-9#*]\uFE0F?\u20E3/u.test(parts[0].segment)) throw new Oops(400, 'Pick one emoji');
	return parts[0].segment;
}

/* The main currency first, then the others in the order given */
export function cleanCurrencies(main, list) {
	const want = Array.isArray(list) ? list.filter(c => CURRENCIES.includes(c)) : [];
	return [...new Set([main, ...want])];
}

export const currenciesOf = row => {
	try {
		const list = JSON.parse(row.currencies);
		if (Array.isArray(list) && list.length) return list;
	} catch {}
	return [row.currency];
};

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => LETTERS[b % LETTERS.length]).join('');

/* Make a group. The person making it is its first organiser. */
export async function createGroup(db, who, { name, currency, currencies, emoji }) {
	const person = needPerson(who), groupName = cleanName(name, 'group name');
	if (!CURRENCIES.includes(currency)) throw new Oops(400, 'Pick a currency');
	const icon = cleanEmoji(emoji), all = JSON.stringify(cleanCurrencies(currency, currencies));
	const id = crypto.randomUUID();
	for (let tries = 0; ; tries++) {
		const code = newCode();
		try {
			await db.batch([
				db.prepare('INSERT INTO groups (id, name, code, currency, emoji, currencies, active_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, groupName, code, currency, icon, all, Date.now()),
				db.prepare('INSERT INTO members (id, group_id, name, organiser, person_id) VALUES (?, ?, ?, 1, ?)').bind(crypto.randomUUID(), id, person.name, person.id),
			]);
			break;
		} catch (err) {
			if (tries > 5) throw err;
		}
	}
	return { id };
}

/* Everything the group page shows, for a member. One trip to the database reads it all. The person's own name and role are taken from
   the list read here, so a change they just made shows straight away. When auth is given (from signInCheck), the sign-in check rides in the same trip. */
export async function groupState(db, id, who, auth) {
	const { extra: [[row], rows, check], expenses, settled, conversions: conv } = await readBooks(db, id, [
		db.prepare('SELECT id, name, emoji, currency, currencies, archived, deleted_at, status FROM groups WHERE id = ?').bind(id),
		db.prepare('SELECT id, name, organiser, done FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE').bind(id),
		...(auth ? [auth.read] : []),
	]);
	if (auth) who = auth.check(check[0]);
	const { currencies: _, archived: __, deleted_at: ___, status: stored, ...rest } = row, group = { ...rest, currencies: currenciesOf(row) };
	const members = rows.map(m => ({ id: m.id, name: m.name, organiser: !!m.organiser }));
	const mine = who?.id && rows.find(m => m.id === who.id);
	const me = mine ? { ...who, name: mine.name, organiser: !!mine.organiser || !!who.admin } : who;
	const owed = owing(expenses, settled, linesOf(conv));
	const last = conv.at(-1)?.at ?? 0;
	const worked = statusOf({ archived: !!row.archived, expenses, members: rows, payments: owed.payments }), status = row.deleted_at ? 'deleted' : worked;
	// The home page reads the stored status. Any change to a group comes back through here, so this is where it is kept right.
	if (stored !== worked) await db.prepare('UPDATE groups SET status = ? WHERE id = ?').bind(worked, id).run();
	// Items entered before the newest conversion can't change until it is undone
	const locked = x => ({ ...x, locked: x.at < last });
	const conversions = conv.map(({ lines, ...c }) => ({ ...c, undo: undoable(c, conv, settled) }));
	return { group, me, members, status, done: rows.filter(m => m.done).map(m => m.id), expenses: expenses.map(locked), ...owed, settled: owed.settled.map(locked), conversions };
}

/* An organiser changes which currencies members can use. One that an expense uses has to stay. */
export async function saveCurrencies(db, groupId, who, { currencies }) {
	needOrganiser(who);
	const row = await db.prepare('SELECT currency, currencies FROM groups WHERE id = ?').bind(groupId).first();
	const want = cleanCurrencies(row.currency, currencies);
	const used = (await db.prepare('SELECT DISTINCT currency FROM expenses WHERE group_id = ?').bind(groupId).all()).results.find(r => !want.includes(r.currency));
	if (used) throw new Oops(409, `Some expenses use ${used.currency}`);
	await db.prepare('UPDATE groups SET currencies = ? WHERE id = ?').bind(JSON.stringify(want), groupId).run();
}

/* An organiser renames the group or changes its icon */
export async function saveGroup(db, groupId, who, { name, emoji }) {
	needOrganiser(who);
	await db.prepare('UPDATE groups SET name = ?, emoji = ? WHERE id = ?').bind(cleanName(name, 'group name'), cleanEmoji(emoji), groupId).run();
}

/* Work out a group's status from its books and keep it. For changes that don't return the group, and for groups whose status was never worked out. */
export async function refreshStatus(db, id) {
	const { extra: [[row], rows], expenses, settled, conversions: conv } = await readBooks(db, id, [
		db.prepare('SELECT archived FROM groups WHERE id = ?').bind(id),
		db.prepare('SELECT done FROM members WHERE group_id = ? AND removed = 0').bind(id),
	]);
	if (!row) return null;
	const status = statusOf({ archived: !!row.archived, expenses, members: rows, payments: owing(expenses, settled, linesOf(conv)).payments });
	await db.prepare('UPDATE groups SET status = ? WHERE id = ?').bind(status, id).run();
	return status;
}
