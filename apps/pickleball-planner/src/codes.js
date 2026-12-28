import { Oops } from './http.js';
import { EVERYDAY, PICKLEBALL } from './code-words.js';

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
	const saved = Object.fromEntries((await db.prepare('SELECT key, value FROM settings').all()).results.map(r => [r.key, r.value]));
	const start = { member: (saved.member_code ?? env.MEMBER_CODE ?? '').trim(), organiser: (saved.organiser_code ?? env.ORGANISER_CODE ?? '').trim() };
	if (ROLES.some(role => start[role].length < 4) || keyOf(start.member) === keyOf(start.organiser)) throw new Oops(503, "The codes aren't set up yet");
	const save = db.prepare("INSERT OR IGNORE INTO group_codes (key, group_id, role, code) VALUES (?, 'first', ?, ?)");
	await db.batch(ROLES.map(role => save.bind(keyOf(start[role]), role, start[role])));
}

/* The group and role a code opens, or null */
export const findCode = (db, code) => db.prepare('SELECT group_id, role FROM group_codes WHERE key = ?').bind(keyOf(code)).first();
