import { Oops } from './http.js';
import { cleanName, refreshStatus } from './groups.js';
import { needAdmin, needPerson } from './auth.js';
import { hasExpenses } from './expenses.js';
import { home } from './home.js';

const byName = (db, name) => db.prepare('SELECT id, deleted_at FROM people WHERE name = ? COLLATE NOCASE').bind(name).first();

/* The person with this name, added if nobody has it yet. A deleted person's name stays theirs until an admin restores or erases them. */
export async function findOrAddPerson(db, name) {
	const found = await byName(db, name);
	if (found?.deleted_at) throw new Oops(409, 'That name was deleted');
	if (found) return found.id;
	await db.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').bind(crypto.randomUUID(), name).run();
	return (await byName(db, name)).id;
}

/* What the phone needs after the code: who it is, the names to pick from, and its groups. An admin sees every group. */
export async function me(db, who) {
	const base = { admin: who.admin, person: who.person };
	if (!who.person) return { ...base, people: (await db.prepare('SELECT id, name FROM people WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE').all()).results };
	const groups = who.admin
		? await db.prepare('SELECT id, name, emoji FROM groups WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE').all()
		: await db.prepare(
			'SELECT id, name, emoji FROM groups WHERE deleted_at IS NULL AND id IN (SELECT group_id FROM members WHERE person_id = ? AND removed = 0) ORDER BY name COLLATE NOCASE',
		).bind(who.person.id).all();
	return { ...base, groups: groups.results };
}

/* Pick a name from the list by id, or add one by name. The reply is the home page, so the phone needs nothing more to open it. */
export async function pickName(db, who, { id, name }) {
	let person;
	if (id) {
		person = await db.prepare('SELECT id, name FROM people WHERE id = ? AND deleted_at IS NULL').bind(String(id)).first();
		if (!person) throw new Oops(404, 'That name is no longer listed');
	} else {
		const added = cleanName(name);
		person = { id: crypto.randomUUID(), name: added };
		// A name that is taken, even by someone deleted, is refused by the unique name
		const { meta } = await db.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').bind(person.id, added).run();
		if (!meta.changes) throw new Oops(409, 'That name is already listed');
	}
	await db.prepare('UPDATE app_sign_ins SET person_id = ? WHERE token = ?').bind(person.id, who.token).run();
	return home(db, { ...who, person });
}

/* Change your name everywhere you are listed */
export async function renamePerson(db, who, { name }) {
	const mine = needPerson(who), next = cleanName(name);
	const clash = await db.prepare('SELECT 1 FROM people WHERE name = ? COLLATE NOCASE AND id != ?').bind(next, mine.id).first();
	const used = await db.prepare(
		'SELECT 1 FROM members WHERE name = ?2 COLLATE NOCASE AND removed = 0 AND person_id != ?1 AND group_id IN (SELECT group_id FROM members WHERE person_id = ?1 AND removed = 0)',
	).bind(mine.id, next).first();
	if (clash || used) throw new Oops(409, 'That name is already listed');
	await db.batch([
		db.prepare('UPDATE people SET name = ? WHERE id = ?').bind(next, mine.id),
		db.prepare('UPDATE members SET name = ? WHERE person_id = ?').bind(next, mine.id),
	]);
	return me(db, { ...who, person: { id: mine.id, name: next } });
}

export async function signOut(db, who) {
	await db.prepare('DELETE FROM app_sign_ins WHERE token = ?').bind(who.token).run();
	return {};
}

/* ---------- The People page, for an admin ---------- */

/* Every person with the groups they are in, in one trip. A group that was deleted doesn't count towards the numbers, but still keeps its people. */
export async function people(db, who) {
	needAdmin(who);
	const [list, rows] = (await db.batch([
		db.prepare('SELECT id, name, deleted_at FROM people ORDER BY name COLLATE NOCASE'),
		db.prepare('SELECT m.person_id AS p, g.id AS g, g.name AS gname, m.organiser AS o, g.deleted_at AS gone FROM members m JOIN groups g ON g.id = m.group_id WHERE m.removed = 0 AND m.person_id IS NOT NULL ORDER BY g.name COLLATE NOCASE'),
	])).map(r => r.results);
	const of = new Map();
	for (const r of rows) (of.get(r.p) ?? of.set(r.p, []).get(r.p)).push({ id: r.g, name: r.gname, organiser: !!r.o, gone: !!r.gone });
	const out = list.map(p => ({ id: p.id, name: p.name, deleted: !!p.deleted_at, groups: of.get(p.id) ?? [] }));
	return { people: out.filter(p => !p.deleted), deleted: out.filter(p => p.deleted) };
}

const one = async (db, id) => {
	const p = await db.prepare('SELECT id, name, deleted_at FROM people WHERE id = ?').bind(String(id)).first();
	if (!p) throw new Oops(404, 'That name is no longer listed');
	return p;
};

/* Make a person an organiser of a group they are in, or not. A group keeps at least one. */
export async function setPersonOrganiser(db, who, { person, group, organiser }) {
	needAdmin(who);
	const m = await db.prepare('SELECT id, organiser FROM members WHERE person_id = ? AND group_id = ? AND removed = 0').bind(String(person), String(group)).first();
	if (!m) throw new Oops(404, "That person isn't in the group");
	if (!organiser && m.organiser) {
		const others = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ? AND organiser = 1 AND removed = 0 AND id != ?').bind(group, m.id).first();
		if (!others.n) throw new Oops(409, 'The group needs an organiser');
	}
	await db.prepare('UPDATE members SET organiser = ? WHERE id = ?').bind(organiser ? 1 : 0, m.id).run();
}

/* True when an expense, share, payment or conversion refers to this member, or they marked a payment */
const refersTo = async (db, memberId) => (await hasExpenses(db, memberId)) || !!(await db.prepare('SELECT 1 FROM settled WHERE created_by = ?').bind(memberId).first());

/* Delete a person. Someone in a group is hidden and can be restored: their expenses, payments and balances are untouched. Someone in no group
   is erased for good, which frees the name, unless something still refers to them, and then they are hidden instead. */
export async function deletePerson(db, who, { person }) {
	needAdmin(who);
	const p = await one(db, person);
	const rows = (await db.prepare('SELECT m.id, m.organiser, m.group_id, m.removed, g.name AS gname FROM members m JOIN groups g ON g.id = m.group_id WHERE m.person_id = ?').bind(p.id).all()).results;
	const active = rows.filter(r => !r.removed);
	for (const r of active.filter(r => r.organiser)) {
		const others = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ? AND organiser = 1 AND removed = 0 AND id != ?').bind(r.group_id, r.id).first();
		if (!others.n) throw new Oops(409, `${p.name} is the only organiser of ${r.gname}. Make someone else organiser first.`);
	}
	let referred = false;
	for (const r of rows) if (await refersTo(db, r.id)) { referred = true; break; }
	if (!active.length && !referred) {
		await db.batch([
			db.prepare('DELETE FROM app_sign_ins WHERE person_id = ?').bind(p.id),
			db.prepare('DELETE FROM members WHERE person_id = ?').bind(p.id),
			db.prepare('DELETE FROM people WHERE id = ?').bind(p.id),
		]);
		return { erased: true };
	}
	// Hidden. Their member rows that nothing refers to leave the group lists, as Remove does. The rest stay, so every balance and history line is the same.
	const free = [];
	for (const r of active) if (!(await refersTo(db, r.id))) free.push(r.id);
	await db.batch([
		db.prepare('UPDATE people SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').bind(Date.now(), p.id),
		db.prepare('DELETE FROM app_sign_ins WHERE person_id = ?').bind(p.id),
		...free.map(id => db.prepare('UPDATE members SET removed = 1 WHERE id = ?').bind(id)),
	]);
	// Someone leaving a group can change whether everyone left is done
	for (const g of new Set(active.filter(r => free.includes(r.id)).map(r => r.group_id))) await refreshStatus(db, g);
	return { erased: false, hiddenOnly: !active.length && referred };
}

export async function restorePerson(db, who, { person }) {
	needAdmin(who);
	const p = await one(db, person);
	await db.prepare('UPDATE people SET deleted_at = NULL WHERE id = ?').bind(p.id).run();
}
