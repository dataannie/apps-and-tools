import { Oops } from './http.js';
import { cleanName } from './groups.js';
import { findOrAddPerson } from './people.js';
import { needOrganiser } from './auth.js';
import { hasExpenses, hasExpensesRead } from './expenses.js';

const find = async (db, groupId, id) => {
	const m = await db.prepare('SELECT id, organiser FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(id), groupId).first();
	if (!m) throw new Oops(404, 'That member is not listed');
	return m;
};

/* Another organiser must be left to look after the group */
const othersLeft = async (db, groupId, id) =>
	(await db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ? AND organiser = 1 AND removed = 0 AND id != ?').bind(groupId, id).first()).n > 0;

export async function addMember(db, groupId, who, { name }) {
	needOrganiser(who);
	const added = cleanName(name);
	const { meta } = await db.prepare('INSERT OR IGNORE INTO members (id, group_id, name, person_id) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), groupId, added, await findOrAddPerson(db, added)).run();
	if (!meta.changes) throw new Oops(409, 'That name is already listed');
}

export async function renameMember(db, groupId, who, { id, name }) {
	if (id !== who.id) needOrganiser(who);
	await find(db, groupId, id);
	const { meta } = await db.prepare(
		'UPDATE members SET name = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE AND removed = 0 AND id != ?)',
	).bind(cleanName(name), id, groupId, cleanName(name), id).run();
	if (!meta.changes) throw new Oops(409, 'That name is already listed');
}

export async function setOrganiser(db, groupId, who, { id, organiser }) {
	needOrganiser(who);
	const m = await find(db, groupId, id);
	if (!organiser && m.organiser && !(await othersLeft(db, groupId, id))) throw new Oops(409, 'The group needs an organiser');
	await db.prepare('UPDATE members SET organiser = ? WHERE id = ?').bind(organiser ? 1 : 0, id).run();
}

/* What taking someone out of the group depends on, read in one trip: who they are, whether another organiser is left, and whether anything refers to them */
async function leaving(db, groupId, id) {
	const [[m], [others], [used]] = (await db.batch([
		db.prepare('SELECT id, organiser FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(id), groupId),
		db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ? AND organiser = 1 AND removed = 0 AND id != ?').bind(groupId, String(id)),
		hasExpensesRead(db, id),
	])).map(r => r.results);
	return { m, othersLeft: others.n > 0, used: !!used };
}

export async function removeMember(db, groupId, who, { id }) {
	needOrganiser(who);
	const { m, othersLeft, used } = await leaving(db, groupId, id);
	if (!m) throw new Oops(404, 'That member is not listed');
	if (m.organiser && !othersLeft) throw new Oops(409, 'The group needs an organiser');
	if (used) throw new Oops(409, 'They have expenses, so they can stay in the group');
	await db.prepare('UPDATE members SET removed = 1 WHERE id = ?').bind(String(id)).run();
}

/* Take yourself out of a group, as long as it keeps an organiser and nothing refers to you */
export async function leaveGroup(db, groupId, who) {
	if (!who.id) throw new Oops(409, "You aren't listed in this group");
	const { m, othersLeft, used } = await leaving(db, groupId, who.id);
	if (!m) throw new Oops(404, 'That member is not listed');
	if (m.organiser && !othersLeft) throw new Oops(409, 'The group needs an organiser');
	if (used) throw new Oops(409, 'You have expenses here, so you stay in the group');
	await db.prepare('UPDATE members SET removed = 1 WHERE id = ?').bind(who.id).run();
}
