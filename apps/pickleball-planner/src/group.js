import { Oops } from './http.js';
import { cleanName, codes, sameCode } from './auth.js';

const KEYS = { member: 'member_code', organiser: 'organiser_code' };

export function needOrganiser(who) {
	if (!who) throw new Oops(401, 'Enter the code again');
	if (who.role !== 'organiser' || !who.me) throw new Oops(403, 'Only organisers can do that');
}

/* Everyone's name, for adding players */
export const members = async db => (await db.prepare('SELECT id, name FROM members WHERE removed = 0').all()).results;

/* What the Group tab shows. Only ever sent to organisers. */
export async function group(db, env) {
	const { results } = await db.prepare('SELECT id, name, organiser FROM members WHERE removed = 0').all();
	return { codes: await codes(db, env), members: results.map(m => ({ ...m, organiser: !!m.organiser })) };
}

/* Returns the new member's id */
export async function addMember(db, name) {
	const id = crypto.randomUUID();
	const { meta } = await db.prepare('INSERT OR IGNORE INTO members (id, name) VALUES (?, ?)').bind(id, cleanName(name)).run();
	if (!meta.changes) throw new Oops(409, 'That name is already taken');
	return id;
}

const listed = async (db, id) => {
	const row = await db.prepare('SELECT id, organiser FROM members WHERE id = ? AND removed = 0').bind(String(id)).first();
	if (!row) throw new Oops(404, 'That name is no longer listed');
	return row;
};

export async function renameMember(db, { id, name }) {
	await listed(db, id);
	const { meta } = await db.prepare('UPDATE OR IGNORE members SET name = ? WHERE id = ?').bind(cleanName(name), String(id)).run();
	if (!meta.changes) throw new Oops(409, 'That name is already taken');
}

/* The count is part of each write, so two organisers can't remove each other at the same moment */
const NOT_LAST = '(organiser = 0 OR (SELECT COUNT(*) FROM members WHERE organiser = 1 AND removed = 0) > 1)';

export async function setOrganiser(db, { id, organiser }) {
	await listed(db, id);
	const { meta } = organiser
		? await db.prepare('UPDATE members SET organiser = 1 WHERE id = ?').bind(String(id)).run()
		: await db.prepare(`UPDATE members SET organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

export async function removeMember(db, who, { id }) {
	if (id === who.me.id) throw new Oops(409, "You can't remove yourself");
	await listed(db, id);
	const { meta } = await db.prepare(`UPDATE members SET removed = 1, organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

/* Change a code and sign out everyone who used the old one, except the organiser changing it */
export async function changeCode(db, env, who, { which, code }) {
	if (!Object.hasOwn(KEYS, which)) throw new Oops(400, 'Something went wrong');
	const value = typeof code === 'string' ? code.trim() : '';
	if (value.length < 4) throw new Oops(400, 'Use at least 4 characters');
	if (value.length > 40) throw new Oops(400, 'Use 40 characters or fewer');
	const set = await codes(db, env), other = which === 'member' ? 'organiser' : 'member';
	if (sameCode(value, set[other])) throw new Oops(409, 'The two codes must differ');
	if (value === set[which]) return;
	const [{ meta }] = await db.batch([
		db.prepare('UPDATE settings SET value = ?1 WHERE key = ?2 AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?3 AND LOWER(value) = LOWER(?1))')
			.bind(value, KEYS[which], KEYS[other]),
		db.prepare('DELETE FROM sign_ins WHERE role = ? AND token <> ? AND EXISTS (SELECT 1 FROM settings WHERE key = ? AND value = ?)')
			.bind(which, who.token, KEYS[which], value),
	]);
	if (!meta.changes) throw new Oops(409, 'The two codes must differ');
}
