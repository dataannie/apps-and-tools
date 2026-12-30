import { Oops } from './http.js';
import { codesOf, firstCodes, withNewCode } from './codes.js';
import { together } from './together.js';
import { isCalled } from '../public/words.js';

export function needAdmin(who) {
	if (!who) throw new Oops(401, 'Enter the code again');
	if (!who.admin) throw new Oops(403, 'Only the super admin can do that');
}

/* Every group, oldest first, with its codes unless it's archived. Only ever sent to the super admin. */
export async function groups(db, env) {
	// Before the first group has codes, the rest still show
	await firstCodes(db, env).catch(() => {});
	const { results } = await db.prepare(
		`SELECT g.id, g.name, g.archived, COUNT(m.id) AS players, COALESCE(SUM(m.organiser), 0) AS organisers
		FROM play_groups g LEFT JOIN members m ON m.group_id = g.id AND m.removed = 0 GROUP BY g.id ORDER BY g.rowid`,
	).all();
	const read = together(db);
	return Promise.all(results.map(async g => ({ ...g, archived: !!g.archived, codes: g.archived ? {} : await codesOf(read, g.id) })));
}

async function groupName(db, typed, id = '') {
	const name = typeof typed === 'string' ? typed.trim().replace(/\s+/g, ' ') : '';
	if (!name) throw new Oops(400, 'Add a group name');
	if (name.length > 40) throw new Oops(400, 'Use 40 characters or fewer');
	if (await db.prepare('SELECT 1 FROM play_groups WHERE name = ? COLLATE NOCASE AND id <> ?').bind(name, id).first()) throw new Oops(409, 'Another group has that name');
	return name;
}

/* Returns the new group's id. Its first organiser is whoever uses the organiser code first. */
export async function createGroup(db, body) {
	const name = await groupName(db, body.name), id = crypto.randomUUID();
	const save = db.prepare('INSERT INTO group_codes (key, group_id, role, code) VALUES (?, ?, ?, ?)');
	await withNewCode('member', (member, memberKey) => withNewCode('organiser', (organiser, organiserKey) => db.batch([
		db.prepare('INSERT INTO play_groups (id, name) VALUES (?, ?)').bind(id, name),
		save.bind(memberKey, id, 'member', member),
		save.bind(organiserKey, id, 'organiser', organiser),
	])));
	return id;
}

export async function renameGroup(db, { id, name }) {
	const { meta } = await db.prepare('UPDATE play_groups SET name = ? WHERE id = ?').bind(await groupName(db, name, String(id)), String(id)).run();
	if (!meta.changes) throw gone();
}

const gone = () => new Oops(404, 'That group is no longer listed');

/* Its sign-ins are kept, and work again once the group is restored */
export async function archiveGroup(db, { id }) {
	const { meta } = await db.prepare('UPDATE play_groups SET archived = 1 WHERE id = ?').bind(String(id)).run();
	if (!meta.changes) throw gone();
}

export async function restoreGroup(db, { id }) {
	const { meta } = await db.prepare('UPDATE play_groups SET archived = 0 WHERE id = ?').bind(String(id)).run();
	if (!meta.changes) throw gone();
}

/* Delete an archived group and everything in it. Players' answers, rounds and scores go with their sessions. */
export async function deleteGroup(db, { id, name }) {
	const group = String(id), found = await db.prepare('SELECT name, archived FROM play_groups WHERE id = ?').bind(group).first();
	if (!found) throw gone();
	if (!found.archived) throw new Oops(409, 'Archive the group first');
	if (!isCalled(found, name)) throw new Oops(400, "That name doesn't match");
	// Each step checks again, so a group restored at the same moment keeps everything. Rows go before the ones they link to.
	const archived = 'AND EXISTS (SELECT 1 FROM play_groups WHERE id = ?1 AND archived = 1)';
	await db.batch([
		...['sign_ins', 'hosted', 'sessions', 'venues', 'members', 'group_codes'].map(table => db.prepare(`DELETE FROM ${table} WHERE group_id = ?1 ${archived}`).bind(group)),
		db.prepare('DELETE FROM play_groups WHERE id = ? AND archived = 1').bind(group),
	]);
}
