import { Oops } from './http.js';
import { cleanName, codes, sameCode } from './auth.js';

const KEYS = { member: 'member_code', organiser: 'organiser_code' };

export function needOrganiser(who) {
	if (!who) throw new Oops(401, 'Enter the code again');
	if (who.role !== 'organiser' || !who.me) throw new Oops(403, 'Only organisers can do that');
}

/* Everyone's name, for adding players. Only organisers get skill levels. */
export const members = async (db, organiser) => (await db.prepare(`SELECT id, name${organiser ? ', level' : ''} FROM members WHERE removed = 0`).all()).results;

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

export async function setOrganiser(db, env, who, { id, organiser, code }) {
	const member = await listed(db, id);
	if (!organiser && member.organiser && id !== who.me.id) return dropOrganiser(db, env, who, member.id, 'organiser = 0', code);
	const { meta } = organiser
		? await db.prepare('UPDATE members SET organiser = 1 WHERE id = ?').bind(String(id)).run()
		: await db.prepare(`UPDATE members SET organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

export async function removeMember(db, env, who, { id, code }) {
	if (id === who.me.id) throw new Oops(409, "You can't remove yourself");
	const member = await listed(db, id);
	if (member.organiser) return dropOrganiser(db, env, who, member.id, 'removed = 1, organiser = 0', code);
	const { meta } = await db.prepare(`UPDATE members SET removed = 1, organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

/* The new code without spaces around it, and the two codes in use now */
async function newCode(db, env, which, code) {
	if (!Object.hasOwn(KEYS, which)) throw new Oops(400, 'Something went wrong');
	const value = typeof code === 'string' ? code.trim() : '';
	if (value.length < 4) throw new Oops(400, 'Use at least 4 characters');
	if (value.length > 40) throw new Oops(400, 'Use 40 characters or fewer');
	const set = await codes(db, env);
	if (sameCode(value, set[which === 'member' ? 'organiser' : 'member'])) throw new Oops(409, 'The two codes must differ');
	return { value, set };
}

/* Save a code if it differs from the other one. more is a further check, with its values after the first three. */
const saveCode = (db, which, value, more = '', ...values) => db.prepare(
	`UPDATE settings SET value = ?1 WHERE key = ?2 AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?3 AND LOWER(value) = LOWER(?1)) ${more}`,
).bind(value, KEYS[which], KEYS[which === 'member' ? 'organiser' : 'member'], ...values);

/* Sign out everyone who used the old code, except the organiser changing it */
const signOut = (db, who, which, value) => db.prepare('DELETE FROM sign_ins WHERE role = ? AND token <> ? AND EXISTS (SELECT 1 FROM settings WHERE key = ? AND value = ?)')
	.bind(which, who.token, KEYS[which], value);

export async function changeCode(db, env, who, { which, code }) {
	const { value, set } = await newCode(db, env, which, code);
	if (value === set[which]) return;
	const [{ meta }] = await db.batch([saveCode(db, which, value), signOut(db, who, which, value)]);
	if (!meta.changes) throw new Oops(409, 'The two codes must differ');
}

/* Remove another organiser, or take the role away. They know the organiser code, so it changes in the same step.
   The code only changes if they are still an organiser and not the last one, and the rest only happens if the code changed. */
async function dropOrganiser(db, env, who, id, update, code) {
	if (code === undefined) throw new Oops(409, 'Add a new organiser code');
	const { value, set } = await newCode(db, env, 'organiser', code);
	if (sameCode(value, set.organiser)) throw new Oops(409, 'Use a different code from the current one');
	const [{ meta }] = await db.batch([
		saveCode(db, 'organiser', value, `AND EXISTS (SELECT 1 FROM members WHERE id = ?4 AND organiser = 1 AND removed = 0)
			AND (SELECT COUNT(*) FROM members WHERE organiser = 1 AND removed = 0) > 1`, id),
		db.prepare(`UPDATE members SET ${update} WHERE id = ? AND EXISTS (SELECT 1 FROM settings WHERE key = 'organiser_code' AND value = ?) AND ${NOT_LAST}`).bind(id, value),
		signOut(db, who, 'organiser', value),
	]);
	if (!meta.changes) throw new Oops(409, 'The organisers have changed. Try again.');
}
