import { Oops } from './http.js';
import { addMember, cleanName } from './auth.js';
import { codesOf, withNewCode } from './codes.js';

export function needOrganiser(who) {
	if (!who) throw new Oops(401, 'Enter the code again');
	if (who.role !== 'organiser' || !who.me) throw new Oops(403, 'Only organisers can do that');
}

/* Everyone's name, for adding players. Only organisers get skill levels and ranks. */
export const members = async (db, who) => (await db.prepare(`SELECT id, name${who.role === 'organiser' ? ', level, rank' : ''} FROM members WHERE group_id = ? AND removed = 0`).bind(who.group).all()).results;

/* What the Group tab shows. Only ever sent to organisers. */
export async function group(db, who) {
	const [{ results }, codes] = await Promise.all([
		db.prepare('SELECT id, name, organiser FROM members WHERE group_id = ? AND removed = 0').bind(who.group).all(),
		codesOf(db, who.group),
	]);
	return { codes, members: results.map(m => ({ ...m, organiser: !!m.organiser })) };
}

/* Returns the new member's id */
export const add = async (db, who, { name }) => (await addMember(db, who, name)).id;

const listed = async (db, who, id) => {
	const row = await db.prepare('SELECT id, organiser FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(id), who.group).first();
	if (!row) throw new Oops(404, 'That name is no longer listed');
	return row;
};

export async function renameMember(db, who, { id, name }) {
	await listed(db, who, id);
	const { meta } = await db.prepare('UPDATE OR IGNORE members SET name = ? WHERE id = ?').bind(cleanName(name), String(id)).run();
	if (!meta.changes) throw new Oops(409, 'That name is already listed');
}

/* The count is part of each write, so two organisers can't remove each other at the same moment */
const NOT_LAST = '(organiser = 0 OR (SELECT COUNT(*) FROM members m WHERE m.group_id = members.group_id AND m.organiser = 1 AND m.removed = 0) > 1)';

export async function setOrganiser(db, who, { id, organiser, code }) {
	const member = await listed(db, who, id);
	if (!organiser && member.organiser && id !== who.me.id) return dropOrganiser(db, who, member.id, 'organiser = 0', code);
	const { meta } = organiser
		? await db.prepare('UPDATE members SET organiser = 1 WHERE id = ?').bind(String(id)).run()
		: await db.prepare(`UPDATE members SET organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

export async function removeMember(db, who, { id, code }) {
	if (id === who.me.id) throw new Oops(409, "You can't remove yourself");
	const member = await listed(db, who, id);
	if (member.organiser) return dropOrganiser(db, who, member.id, 'removed = 1, organiser = 0', code);
	const { meta } = await db.prepare(`UPDATE members SET removed = 1, organiser = 0 WHERE id = ? AND ${NOT_LAST}`).bind(String(id)).run();
	if (!meta.changes) throw new Oops(409, 'Keep at least one organiser');
}

/* Codes were typed before the app made them, and an old page still asks for one */
function noTyping(code) {
	if (code !== undefined) throw new Oops(409, 'The app makes the codes now. Reload the page.');
}

/* Save a new code. more is a further check, with its values after the first four. */
const saveCode = (db, who, role, code, key, more = '', ...values) => db.prepare(
	`UPDATE group_codes SET code = ?1, key = ?2 WHERE group_id = ?3 AND role = ?4 ${more}`,
).bind(code, key, who.group, role, ...values);

/* Sign out everyone who used the old code, except the organiser changing it. The super admin has their own code. */
const signOut = (db, who, role, key) => db.prepare('DELETE FROM sign_ins WHERE group_id = ?1 AND role = ?2 AND admin IS NULL AND token <> ?3 AND EXISTS (SELECT 1 FROM group_codes WHERE group_id = ?1 AND role = ?2 AND key = ?4)')
	.bind(who.group, role, who.token, key);

export async function changeCode(db, who, { which, code: typed }) {
	noTyping(typed);
	if (which !== 'member' && which !== 'organiser') throw new Oops(400, 'Something went wrong');
	await withNewCode(which, (code, key) => db.batch([saveCode(db, who, which, code, key), signOut(db, who, which, key)]));
}

/* Remove another organiser, or take the role away. They know the organiser code, so it changes in the same step.
   The code only changes if they are still an organiser and not the last one, and the rest only happens if the code changed. */
async function dropOrganiser(db, who, id, update, typed) {
	noTyping(typed);
	const [{ meta }] = await withNewCode('organiser', (code, key) => db.batch([
		saveCode(db, who, 'organiser', code, key, `AND EXISTS (SELECT 1 FROM members WHERE id = ?5 AND organiser = 1 AND removed = 0)
			AND (SELECT COUNT(*) FROM members WHERE group_id = ?3 AND organiser = 1 AND removed = 0) > 1`, id),
		db.prepare(`UPDATE members SET ${update} WHERE id = ? AND EXISTS (SELECT 1 FROM group_codes WHERE group_id = ? AND key = ?) AND ${NOT_LAST}`).bind(id, who.group, key),
		signOut(db, who, 'organiser', key),
	]));
	if (!meta.changes) throw new Oops(409, 'The organisers have changed. Try again.');
}
