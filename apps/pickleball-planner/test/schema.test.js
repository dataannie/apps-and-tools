import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, MIGRATIONS } from '../src/schema.js';
import { fakeD1 } from './d1.js';

const tables = async db =>
	(await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results.map(r => r.name);

test('an empty database gets every table', async () => {
	const db = fakeD1();
	assert.equal(await migrate(db), MIGRATIONS.length);
	assert.deepEqual(await tables(db), [
		'changes', 'code_tries', 'group_codes', 'hosted', 'hosted_scores', 'members', 'place_searches', 'play_groups', 'rsvps', 'schema_versions', 'sessions', 'settings', 'sign_ins', 'time_options', 'venues', 'votes',
	]);
});

test('running again keeps the data', async () => {
	const db = fakeD1();
	await migrate(db);
	await db.prepare("INSERT INTO members (id, name) VALUES ('m1', 'Sam')").run();
	await migrate(db);
	assert.equal((await db.prepare('SELECT name FROM members').first()).name, 'Sam');
});

test('two requests at once both succeed', async () => {
	const db = fakeD1();
	assert.deepEqual(await Promise.all([migrate(db), migrate(db)]), [MIGRATIONS.length, MIGRATIONS.length]);
});

test('a failed change leaves nothing behind and is reported', async () => {
	const db = fakeD1();
	await assert.rejects(migrate(db, [['CREATE TABLE a (id TEXT)', 'NOT SQL']]));
	assert.deepEqual(await tables(db), ['schema_versions']);
	assert.equal(await migrate(db, [['CREATE TABLE a (id TEXT)']]), 1);
});

test('everything from before there were several groups moves into the first one', async () => {
	const db = fakeD1(), before = MIGRATIONS.findIndex(m => m.some(sql => sql.includes('CREATE TABLE play_groups')));
	await migrate(db, MIGRATIONS.slice(0, before));
	for (const sql of [
		"INSERT INTO members (id, name, organiser, level, rank) VALUES ('m1', 'Jo', 1, 3, 1.5), ('m2', 'Sam', 0, NULL, NULL)",
		"INSERT INTO members (id, name, removed) VALUES ('m3', 'Sam', 1)",
		"INSERT INTO venues (id, name, address, rate_cents, notice_hours) VALUES ('v1', 'Hall', 'Street', 2500, 24)",
		"INSERT INTO sessions (id, status, venue_id, starts_at) VALUES ('s1', 'on', 'v1', '2026-12-01T09:00'), ('s2', 'vote', NULL, NULL)",
		"INSERT INTO time_options (id, session_id, starts_at) VALUES ('t1', 's2', '2027-01-09T09:00')",
		"INSERT INTO votes (option_id, member_id, answer) VALUES ('t1', 'm2', 'yes')",
		"INSERT INTO rsvps (id, session_id, member_id, status, paid) VALUES ('r1', 's1', 'm1', 'in', 1)",
		"INSERT INTO hosted (id, session_id, starts_at, host_id, device, state) VALUES ('h1', 's1', '2026-12-01T09:00', 'm1', 'phone', '{}')",
		"INSERT INTO hosted_scores (id, hosted_id, round, court, game, result) VALUES ('x1', 'h1', 0, 'c1', 0, '{}')",
		"INSERT INTO settings (key, value) VALUES ('member_code', 'Rally'), ('organiser_code', 'volley')",
		"INSERT INTO sign_ins (token, role, member_id) VALUES ('abc', 'organiser', 'm1')",
	]) await db.prepare(sql).run();
	const names = (await tables(db)).filter(t => t !== 'schema_versions');
	const read = async () => Object.fromEntries(await Promise.all(names.map(async t => [t, (await db.prepare(`SELECT * FROM ${t}`).all()).results])));
	const old = await read();
	await migrate(db);
	const now = await read();
	for (const t of names) {
		assert.equal(now[t].length, old[t].length, t);
		old[t].forEach((row, i) => {
			for (const column in row) assert.equal(now[t][i][column], row[column], `${t}.${column}`);
			if ('group_id' in now[t][i]) assert.equal(now[t][i].group_id, 'first', t);
		});
	}
	assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM play_groups').first()).n, 1);
});

test('open votes give their venue to each of their times', async () => {
	const db = fakeD1(), before = MIGRATIONS.findIndex(m => m.some(sql => sql.includes('ALTER TABLE time_options')));
	await migrate(db, MIGRATIONS.slice(0, before));
	for (const sql of [
		"INSERT INTO venues (id, name, address, rate_cents, notice_hours) VALUES ('v1', 'Hall', 'Street', 2500, 24)",
		"INSERT INTO members (id, name) VALUES ('m1', 'Sam')",
		"INSERT INTO sessions (id, status, venue_id) VALUES ('s1', 'vote', 'v1'), ('s2', 'vote', NULL)",
		"INSERT INTO time_options (id, session_id, starts_at) VALUES ('t1', 's1', '2027-01-09T09:00'), ('t2', 's1', '2027-01-10T09:00'), ('t3', 's2', '2027-01-09T09:00')",
		"INSERT INTO votes (option_id, member_id, answer) VALUES ('t1', 'm1', 'yes')",
	]) await db.prepare(sql).run();
	await migrate(db);
	assert.deepEqual((await db.prepare('SELECT venue_id FROM time_options ORDER BY id').all()).results.map(t => t.venue_id), ['v1', 'v1', null]);
	assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM votes').first()).n, 1);
});

test("a super admin's open group and names are cleared, and their past sessions still show their name", async () => {
	const db = fakeD1(), before = MIGRATIONS.findIndex(m => m.includes('DROP TABLE admin_names'));
	await migrate(db, MIGRATIONS.slice(0, before));
	for (const sql of [
		"INSERT INTO members (id, name, removed, group_id) VALUES ('admin-first', 'Annie', 1, 'first'), ('m1', 'Jo', 0, 'first')",
		"INSERT INTO hosted (id, starts_at, host_id, device, state, group_id) VALUES ('h1', '2026-12-01T09:00', 'admin-first', 'phone', '{}', 'first')",
		"INSERT INTO sign_ins (token, role, member_id, group_id, admin) VALUES ('a', 'organiser', 'm1', 'first', 'hash'), ('b', 'organiser', 'm1', 'first', NULL)",
		"INSERT INTO admin_names (token, group_id, member_id) VALUES ('a', 'first', 'm1')",
	]) await db.prepare(sql).run();
	await migrate(db);
	assert.deepEqual((await db.prepare('SELECT token, group_id, member_id FROM sign_ins ORDER BY token').all()).results.map(r => ({ ...r })), [{ token: 'a', group_id: '', member_id: null }, { token: 'b', group_id: 'first', member_id: 'm1' }]);
	assert.equal((await db.prepare('SELECT m.name FROM hosted h JOIN members m ON m.id = h.host_id').first()).name, 'Annie');
});
