import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';
import { listExpenses } from './expenses.js';
import { listSettled, owing } from './settle.js';
import { isArchived, statusOf } from './status.js';
import { checkWait, clientOf, needOrganiser, rightCode, signIn, wrongCode } from './auth.js';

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
export async function createGroup(db, { name, currency, currencies, emoji, me }) {
	const groupName = cleanName(name, 'group name'), mine = cleanName(me, 'name');
	if (!CURRENCIES.includes(currency)) throw new Oops(400, 'Pick a currency');
	const icon = cleanEmoji(emoji), all = JSON.stringify(cleanCurrencies(currency, currencies));
	const id = crypto.randomUUID(), memberId = crypto.randomUUID();
	for (let tries = 0; ; tries++) {
		const code = newCode();
		try {
			await db.batch([
				db.prepare('INSERT INTO groups (id, name, code, currency, emoji, currencies) VALUES (?, ?, ?, ?, ?, ?)').bind(id, groupName, code, currency, icon, all),
				db.prepare('INSERT INTO members (id, group_id, name, organiser) VALUES (?, ?, ?, 1)').bind(memberId, id, mine),
			]);
			break;
		} catch (err) {
			if (tries > 5) throw err;
		}
	}
	return { id, token: await signIn(db, memberId) };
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

const listed = (db, id) => db.prepare('SELECT id, name FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE').bind(id).all().then(r => r.results);

/* What to show someone who has a code or link, before they pick a name */
export async function lookup(db, request, ref) {
	const group = await find(db, request, ref);
	return { group, members: await listed(db, group.id) };
}

/* Join with a code or a link by picking a name from the list, or by adding a new one */
export async function join(db, request, { code, group: link, id, name }) {
	const group = await find(db, request, { code, group: link });
	if (await isArchived(db, group.id)) throw new Oops(409, 'This group is archived');
	let memberId = id;
	if (id) {
		const found = await db.prepare('SELECT id FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(id), group.id).first();
		if (!found) throw new Oops(404, 'That name is no longer listed');
	} else {
		memberId = crypto.randomUUID();
		const { meta } = await db.prepare('INSERT OR IGNORE INTO members (id, group_id, name) VALUES (?, ?, ?)').bind(memberId, group.id, cleanName(name)).run();
		if (!meta.changes) throw new Oops(409, 'That name is already listed');
	}
	return { id: group.id, token: await signIn(db, memberId) };
}

/* Everything the group page shows, for a member */
export async function groupState(db, id, who) {
	const row = await db.prepare('SELECT id, name, emoji, currency, currencies, code, archived FROM groups WHERE id = ?').bind(id).first();
	const { currencies: _, archived: __, ...rest } = row, group = { ...rest, currencies: currenciesOf(row) };
	const rows = (await db.prepare(
		'SELECT id, name, organiser, done FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE',
	).bind(id).all()).results;
	const members = rows.map(m => ({ id: m.id, name: m.name, organiser: !!m.organiser }));
	const expenses = await listExpenses(db, id), settled = await listSettled(db, id), owed = owing(expenses, settled);
	const status = statusOf({ archived: !!row.archived, expenses, members: rows, payments: owed.payments });
	return { group, me: who, members, status, done: rows.filter(m => m.done).map(m => m.id), expenses, ...owed };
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
