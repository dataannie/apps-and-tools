import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';
import { listExpenses } from './expenses.js';
import { listSettled, owing } from './settle.js';
import { checkWait, clientOf, rightCode, signIn, wrongCode } from './auth.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const cleanName = (name, what = 'name') => {
	const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
	if (!n) throw new Oops(400, `Add a ${what}`);
	if (n.length > 24) throw new Oops(400, 'Use 24 characters or fewer');
	return n;
};

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => LETTERS[b % LETTERS.length]).join('');
export const cleanCode = code => (typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

/* Make a group. The person making it is its first organiser. */
export async function createGroup(db, { name, currency, me }) {
	const groupName = cleanName(name, 'group name'), mine = cleanName(me, 'name');
	if (!CURRENCIES.includes(currency)) throw new Oops(400, 'Pick a currency');
	const id = crypto.randomUUID(), memberId = crypto.randomUUID();
	for (let tries = 0; ; tries++) {
		const code = newCode();
		try {
			await db.batch([
				db.prepare('INSERT INTO groups (id, name, code, currency) VALUES (?, ?, ?, ?)').bind(id, groupName, code, currency),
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
	const group = await db.prepare('SELECT id, name, currency FROM groups WHERE code = ?').bind(cleanCode(code)).first();
	if (!group) await wrongCode(db, client);
	await rightCode(db, client);
	return group;
}

const listed = (db, id) => db.prepare('SELECT id, name FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE').bind(id).all().then(r => r.results);

/* What to show someone who has a code, before they pick a name */
export async function lookup(db, request, { code }) {
	const group = await byCode(db, request, code);
	return { group, members: await listed(db, group.id) };
}

/* Join with a code by picking a name from the list, or by adding a new one */
export async function join(db, request, { code, id, name }) {
	const group = await byCode(db, request, code);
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
	const group = await db.prepare('SELECT id, name, currency, code FROM groups WHERE id = ?').bind(id).first();
	const members = (await db.prepare(
		'SELECT id, name, organiser FROM members WHERE group_id = ? AND removed = 0 ORDER BY name COLLATE NOCASE',
	).bind(id).all()).results.map(m => ({ ...m, organiser: !!m.organiser }));
	const expenses = await listExpenses(db, id);
	return { group, me: who, members, expenses, ...owing(expenses, await listSettled(db, id)) };
}
