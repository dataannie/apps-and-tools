import { Oops } from './http.js';
import { EVERYDAY, PICKLEBALL } from './code-words.js';

export const hash = async text =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');

const ROLES = ['member', 'organiser'];

/* A code as it's compared. Capitals don't matter, and spaces work in place of hyphens. */
export const keyOf = code => (typeof code === 'string' ? code.trim().toLowerCase().replace(/[\s-]+/g, '-') : '');

function pick(list, count) {
	const left = [...list];
	return Array.from({ length: count }, () => left.splice(crypto.getRandomValues(new Uint32Array(1))[0] % left.length, 1)[0]);
}
/* Pickleball words and one everyday word, such as dink-paddle-maple. Organiser codes have one more. */
export function makeCode(role) {
	const words = pick(PICKLEBALL, role === 'organiser' ? 3 : 2);
	return [...words, ...pick(EVERYDAY.filter(w => !words.includes(w)), 1)].join('-');
}

/* Run save with a new code. In the rare case that another group has the same one, try again. */
export async function withNewCode(role, save) {
	for (let tries = 1; ; tries++) {
		const code = makeCode(role);
		try {
			return await save(code, keyOf(code));
		} catch (err) {
			if (tries === 5 || !/UNIQUE/i.test(err.message)) throw err;
		}
	}
}

/* A group's codes, as { member, organiser } */
export const codesOf = async (db, group) => Object.fromEntries((await db.prepare('SELECT role, code FROM group_codes WHERE group_id = ?').bind(group).all()).results.map(r => [r.role, r.code]));

/* The first group's codes start as hosting secrets, or in the settings table from before there were several groups */
export async function firstCodes(db, env) {
	const now = await codesOf(db, 'first');
	if (now.member && now.organiser) return;
	// The first group can be deleted like any other
	if (!(await db.prepare("SELECT 1 FROM play_groups WHERE id = 'first'").first())) return;
	const saved = Object.fromEntries((await db.prepare('SELECT key, value FROM settings').all()).results.map(r => [r.key, r.value]));
	const start = { member: (saved.member_code ?? env.MEMBER_CODE ?? '').trim(), organiser: (saved.organiser_code ?? env.ORGANISER_CODE ?? '').trim() };
	if (ROLES.some(role => start[role].length < 4) || keyOf(start.member) === keyOf(start.organiser)) throw new Oops(503, "The codes aren't set up yet");
	const save = db.prepare("INSERT OR IGNORE INTO group_codes (key, group_id, role, code) VALUES (?, 'first', ?, ?)");
	await db.batch(ROLES.map(role => save.bind(keyOf(start[role]), role, start[role])));
}

/* The super admin code is a hosting secret. It's off until one of at least 12 characters is set. */
const adminKey = env => {
	const key = keyOf(env.ADMIN_CODE);
	return key.length < 12 ? '' : key;
};
/* A sign-in keeps a hash of the code it used, so changing the secret ends it. '' if there is no code. */
export const adminHash = async env => (adminKey(env) ? hash(adminKey(env)) : '');

/* What a code opens, as { group, role, archived } or { admin: true }, or null. A group's code comes first, so nobody becomes the super admin with one. */
export async function findCode(db, env, code) {
	const key = keyOf(code), found = await db.prepare('SELECT c.group_id AS "group", c.role, g.archived FROM group_codes c JOIN play_groups g ON g.id = c.group_id WHERE c.key = ?').bind(key).first();
	return found ?? (key && await hash(key) === await adminHash(env) ? { admin: true } : null);
}
