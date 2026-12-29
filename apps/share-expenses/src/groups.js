import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';
import { readBooks } from './books.js';
import { owing } from './settle.js';
import { linesOf, undoable } from './convert.js';
import { isArchived, statusOf } from './status.js';
import { checkWait, clientOf, needOrganiser, needPerson, rightCode, wrongCode } from './auth.js';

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
export const cleanCode = code => (typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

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
				db.prepare('INSERT INTO groups (id, name, code, currency, emoji, currencies) VALUES (?, ?, ?, ?, ?, ?)').bind(id, groupName, code, currency, icon, all),
				db.prepare('INSERT INTO members (id, group_id, name, organiser, person_id) VALUES (?, ?, ?, 1, ?)').bind(crypto.randomUUID(), id, person.name, person.id),
			]);
			break;
		} catch (err) {
			if (tries > 5) throw err;
		}
	}
	return { id };
}

/* The group a code opens. Wrong codes slow the person down. */
async function byCode(db, request, code) {
	const client = await clientOf(request);
	await checkWait(db, client);
	const group = await db.prepare('SELECT id, name, emoji, currency FROM groups WHERE code = ?').bind(cleanCode(code)).first();
	if (!group) await wrongCode(db, client);
	await rightCode(db, client);
	return group;
}

/* The group a link opens. The id is long and random, so it can't be guessed and needs no limit on tries. */
async function byId(db, id) {
	const group = typeof id === 'string' && await db.prepare('SELECT id, name, emoji, currency FROM groups WHERE id = ?').bind(id).first();
	if (!group) throw new Oops(404, 'That link is not valid');
	return group;
}
const find = (db, request, { code, group }) => (group !== undefined ? byId(db, group) : byCode(db, request, code));

/* Join with a group's code or link. Someone already listed under your name, here or added by an organiser, becomes you. */
export async function join(db, who, request, { code, group: link }) {
	const person = needPerson(who), group = await find(db, request, { code, group: link });
	if (await isArchived(db, group.id)) throw new Oops(409, 'This group is archived');
	const here = await db.prepare('SELECT id FROM members WHERE group_id = ? AND person_id = ? AND removed = 0').bind(group.id, person.id).first();
	if (!here) {
		const { meta } = await db.prepare(
			`UPDATE members SET person_id = ?1 WHERE group_id = ?2 AND name = ?3 COLLATE NOCASE AND removed = 0 AND person_id IS NULL`,
		).bind(person.id, group.id, person.name).run();
		if (!meta.changes) {
			const added = await db.prepare('INSERT OR IGNORE INTO members (id, group_id, name, person_id) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), group.id, person.name, person.id).run();
			if (!added.meta.changes) throw new Oops(409, 'That name is already listed in this group');
		}
	}
	return { id: group.id };
}

/* Everything the group page shows, for a member. One trip to the database reads it all. The person's own name and role are taken from
   the list read here, so a change they just made shows straight away. */
export async function groupState(db, id, who) {
	const { extra: [[row], rows], expenses, settled, conversions: conv } = await readBooks(db, id, [
		db.prepare('SELECT id, name, emoji, currency, currencies, code, archived FROM groups WHERE id = ?').bind(id),
		db.prepare('SELECT id, name, organiser, done FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE').bind(id),
	]);
	const { currencies: _, archived: __, ...rest } = row, group = { ...rest, currencies: currenciesOf(row) };
	const members = rows.map(m => ({ id: m.id, name: m.name, organiser: !!m.organiser }));
	const mine = who?.id && rows.find(m => m.id === who.id);
	const me = mine ? { ...who, name: mine.name, organiser: !!mine.organiser || !!who.admin } : who;
	const owed = owing(expenses, settled, linesOf(conv));
	const last = conv.at(-1)?.at ?? 0;
	const status = statusOf({ archived: !!row.archived, expenses, members: rows, payments: owed.payments });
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
