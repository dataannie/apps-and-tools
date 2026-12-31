import { me } from './people.js';
import { refreshStatus } from './groups.js';

/* The home page: who this is, and each of their groups with its status, newest activity first (groups with none last, by name). One trip to the database reads it, and the phone gets
   only what the page shows. The status is kept on the group, so no expenses are read. A group whose status was never worked out is worked out now, once. An admin sees every group. */
export async function home(db, who) {
	if (!who.person) return me(db, who);
	const where = who.admin ? '1' : "id IN (SELECT group_id FROM members WHERE person_id = ?1 AND removed = 0) AND deleted_at IS NULL";
	const groups = (await db.prepare(`SELECT id, name, emoji, deleted_at, status FROM groups WHERE ${where} ORDER BY active_at IS NULL, active_at DESC, name COLLATE NOCASE, id`).bind(...(who.admin ? [] : [who.person.id])).all()).results;
	for (const g of groups) if (!g.status) g.status = await refreshStatus(db, g.id);
	return {
		admin: who.admin,
		person: who.person,
		groups: groups.map(({ id, name, emoji, deleted_at: gone, status }) => ({ id, name, emoji, status: gone ? 'deleted' : status })),
	};
}
