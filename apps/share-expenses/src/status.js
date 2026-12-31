import { Oops } from './http.js';
import { needAdmin, needOrganiser } from './auth.js';

/* Active until the group has an expense and every member is done. Then Ready to settle, and Settled once nothing is left to pay. */
export function statusOf({ archived, expenses, members, payments }) {
	if (archived) return 'archived';
	if (!expenses.length || !members.every(m => m.done)) return 'active';
	return payments.length ? 'ready' : 'settled';
}

/* A member says they have finished adding expenses, or takes it back */
export const setDone = (db, groupId, who, { done }) =>
	db.prepare('UPDATE members SET done = ? WHERE id = ?').bind(done ? 1 : 0, who.id).run();

/* An organiser marks every member as done adding. Members can still undo their own mark. */
export async function setAllDone(db, groupId, who) {
	needOrganiser(who);
	await db.prepare('UPDATE members SET done = 1 WHERE group_id = ? AND removed = 0').bind(groupId).run();
}

/* Whoever adds, edits or deletes an expense is no longer done. Everyone else's mark stays. This is a statement to add to the batch that makes the change. */
/* Note that something just happened in the group. Put it in the same batch as the change. */
export const touch = (db, groupId) => db.prepare('UPDATE groups SET active_at = ? WHERE id = ?').bind(Date.now(), groupId);
export const clearDone = (db, groupId, who) => db.prepare('UPDATE members SET done = 0 WHERE id = ? AND group_id = ?').bind(who.id, groupId);

export async function setArchived(db, groupId, who, { archived }) {
	needOrganiser(who);
	await db.prepare('UPDATE groups SET archived = ? WHERE id = ?').bind(archived ? 1 : 0, groupId).run();
}

/* An organiser deletes a group that has been archived. Nothing is erased: the group is hidden from everyone but an admin, who can restore it.
   deleted_by is the name used, so a delete under someone else's name can be traced. */
export async function deleteGroup(db, groupId, who) {
	needOrganiser(who);
	const g = await db.prepare('SELECT archived FROM groups WHERE id = ?').bind(groupId).first();
	if (!g?.archived) throw new Oops(409, 'Archive the group first');
	await db.prepare('UPDATE groups SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL').bind(Date.now(), who.name, groupId).run();
}

export async function restoreGroup(db, groupId, who) {
	needAdmin(who);
	await db.prepare('UPDATE groups SET deleted_at = NULL, deleted_by = NULL WHERE id = ?').bind(groupId).run();
}
