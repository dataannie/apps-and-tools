import { Oops } from './http.js';
import { cleanName } from './groups.js';
import { needPerson } from './auth.js';

const byName = (db, name) => db.prepare('SELECT id FROM people WHERE name = ? COLLATE NOCASE').bind(name).first();

/* The person with this name, added if nobody has it yet */
export async function findOrAddPerson(db, name) {
	const found = await byName(db, name);
	if (found) return found.id;
	await db.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').bind(crypto.randomUUID(), name).run();
	return (await byName(db, name)).id;
}

/* What the phone needs after the code: who it is, the names to pick from, and its groups. An admin sees every group. */
export async function me(db, who) {
	const base = { admin: who.admin, person: who.person };
	if (!who.person) return { ...base, people: (await db.prepare('SELECT id, name FROM people ORDER BY name COLLATE NOCASE').all()).results };
	const groups = who.admin
		? await db.prepare('SELECT id, name, emoji FROM groups ORDER BY name COLLATE NOCASE').all()
		: await db.prepare(
			'SELECT id, name, emoji FROM groups WHERE id IN (SELECT group_id FROM members WHERE person_id = ? AND removed = 0) ORDER BY name COLLATE NOCASE',
		).bind(who.person.id).all();
	return { ...base, groups: groups.results };
}

/* Pick a name from the list by id, or add one by name */
export async function pickName(db, who, { id, name }) {
	let person;
	if (id) {
		person = await db.prepare('SELECT id, name FROM people WHERE id = ?').bind(String(id)).first();
		if (!person) throw new Oops(404, 'That name is no longer listed');
	} else {
		const added = cleanName(name);
		if (await byName(db, added)) throw new Oops(409, 'That name is already listed');
		person = { id: await findOrAddPerson(db, added), name: added };
	}
	await db.prepare('UPDATE app_sign_ins SET person_id = ? WHERE token = ?').bind(person.id, who.token).run();
	return me(db, { ...who, person });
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
