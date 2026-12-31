import test from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATIONS, migrate } from '../src/schema.js';
import { fakeD1 } from './d1.js';

const TABLES = `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'schema_versions' ORDER BY name`;

const plain = rows => rows.map(r => ({ ...r }));

/* Every row of every table, so two databases can be compared */
async function snapshot(db) {
	const out = {};
	for (const { name } of (await db.prepare(TABLES).all()).results) out[name] = (await db.prepare(`SELECT * FROM ${name}`).all()).results.map(r => JSON.stringify(r)).sort();
	return out;
}

/* A database as it was before the newest change, holding a group with expenses, payments and a conversion, and a row in every table */
async function before() {
	const db = fakeD1();
	await migrate(db, MIGRATIONS.slice(0, -2));
	const run = (sql, ...v) => db.prepare(sql).bind(...v).run();
	await run('INSERT INTO people (id, name) VALUES (?, ?), (?, ?)', 'p1', 'Jo', 'p2', 'Sam');
	await run("INSERT INTO groups (id, name, code, currency, emoji, currencies) VALUES ('g1', 'Japan trip', 'ABCDEF', 'AUD', '🇯🇵', '[\"AUD\",\"JPY\"]')");
	await run("INSERT INTO members (id, group_id, name, organiser, person_id) VALUES ('m1', 'g1', 'Jo', 1, 'p1'), ('m2', 'g1', 'Sam', 0, 'p2')");
	await run("INSERT INTO expenses (id, group_id, title, category, date, paid_by, created_by, amount, currency, bucket, bucket_amount, created_at) VALUES ('e1', 'g1', 'Ramen', 'Food', '2026-01-01', 'm1', 'm1', 3000, 'JPY', 'JPY', 3000, 1)");
	await run("INSERT INTO shares (expense_id, member_id, amount) VALUES ('e1', 'm1', 1500), ('e1', 'm2', 1500)");
	await run("INSERT INTO settled (id, group_id, from_member, to_member, currency, amount, created_by, created_at) VALUES ('s1', 'g1', 'm2', 'm1', 'JPY', 500, 'm2', 1)");
	await run("INSERT INTO conversions (id, group_id, currency, rates, created_by, created_at) VALUES ('c1', 'g1', 'AUD', '{}', 'm1', 1)");
	await run("INSERT INTO conversion_lines (conversion_id, member_id, currency, amount, to_amount) VALUES ('c1', 'm1', 'JPY', 1000, 10)");
	await run("INSERT INTO app_sign_ins (token, person_id, admin) VALUES ('t1', 'p1', 0)");
	await run('INSERT INTO code_tries (client, wrong, last_at, wait_until) VALUES (?, 1, ?, 0)', 'c', Date.now());
	return db;
}

test('the active-time migration loses nothing, and a group starts from its latest expense, payment or conversion', async () => {
	const db = await before(), backup = await snapshot(db);
	assert.ok(Object.values(backup).every(rows => rows.length > 0), 'every table has rows to lose');
	assert.equal(await migrate(db), MIGRATIONS.length);
	const after = await snapshot(db);
	// Only the new columns differ, and they are empty
	after.groups = after.groups.map(r => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(r)).filter(([k]) => k !== 'active_at' && k !== 'status')))).sort();
	assert.deepEqual(after, backup);
	// The one new column holds the newest time saved for the group: the expense, payment and conversion above were all saved at 1
	assert.deepEqual(plain((await db.prepare('SELECT id, active_at FROM groups').all()).results), [{ id: 'g1', active_at: 1 }]);
	assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results, []);
	assert.equal((await db.prepare('PRAGMA integrity_check').first()).integrity_check, 'ok');
});

test('the lookups by member and group use an index', async () => {
	const db = await before();
	await migrate(db);
	const plan = async sql => (await db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all()).results.map(r => r.detail).join(' | ');
	for (const sql of [
		'UPDATE members SET done = 0 WHERE group_id = ?1',
		'SELECT 1 FROM expenses WHERE paid_by = ?1 OR created_by = ?1',
		'SELECT 1 FROM shares WHERE member_id = ?1',
		'SELECT 1 FROM settled WHERE from_member = ?1 OR to_member = ?1',
		'SELECT 1 FROM conversion_lines WHERE member_id = ?1',
		'SELECT 1 FROM conversions WHERE created_by = ?1',
	]) assert.doesNotMatch(await plan(sql), /\bSCAN (members|expenses|settled|conversions)\b|SCAN shares(?! USING COVERING)|SCAN conversion_lines(?! USING COVERING)/, sql);
	assert.match(await plan('SELECT 1 FROM shares WHERE member_id = ?1'), /shares_member/);
	assert.match(await plan('SELECT 1 FROM conversion_lines WHERE member_id = ?1'), /conversion_lines_member/);
});

test('running the migrations again changes nothing', async () => {
	const db = await before();
	await migrate(db);
	const done = await snapshot(db);
	await migrate(db);
	assert.deepEqual(await snapshot(db), done);
});

test('the active-time migration takes the latest time of any kind, and leaves a group with none empty', async () => {
	const db = fakeD1();
	await migrate(db, MIGRATIONS.slice(0, -2));
	const run = sql => db.prepare(sql).run();
	await run("INSERT INTO people (id, name) VALUES ('p1', 'Jo')");
	for (const g of ['g1', 'g2', 'g3', 'g4']) await run(`INSERT INTO groups (id, name, code, currency) VALUES ('${g}', '${g}', '${g}${g}${g}', 'AUD')`);
	for (const g of ['g1', 'g2', 'g3']) await run(`INSERT INTO members (id, group_id, name, person_id) VALUES ('m${g}', '${g}', 'Jo', 'p1')`);
	await run("INSERT INTO expenses (id, group_id, title, category, date, paid_by, created_by, amount, currency, bucket, bucket_amount, created_at) VALUES ('e1', 'g1', 'x', 'Food', '2026-01-01', 'mg1', 'mg1', 1, 'AUD', 'AUD', 1, 10)");
	await run("INSERT INTO settled (id, group_id, from_member, to_member, currency, amount, created_by, created_at) VALUES ('s1', 'g1', 'mg1', 'mg1', 'AUD', 1, 'mg1', 30)");
	await run("INSERT INTO conversions (id, group_id, currency, rates, created_by, created_at) VALUES ('c1', 'g2', 'AUD', '{}', 'mg2', 20)");
	await run("INSERT INTO expenses (id, group_id, title, category, date, paid_by, created_by, amount, currency, bucket, bucket_amount, created_at) VALUES ('e2', 'g3', 'x', 'Food', '2026-01-01', 'mg3', 'mg3', 1, 'AUD', 'AUD', 1, 5)");
	await migrate(db);
	assert.deepEqual(plain((await db.prepare('SELECT id, active_at FROM groups ORDER BY id').all()).results), [
		{ id: 'g1', active_at: 30 }, { id: 'g2', active_at: 20 }, { id: 'g3', active_at: 5 }, { id: 'g4', active_at: null },
	]);
});

test('the status migration loses nothing, and every group starts with no status', async () => {
	const db = await before();
	await migrate(db, MIGRATIONS.slice(0, -1));
	const backup = await snapshot(db);
	assert.equal(await migrate(db), MIGRATIONS.length);
	const after = await snapshot(db);
	after.groups = after.groups.map(r => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(r)).filter(([k]) => k !== 'status')))).sort();
	assert.deepEqual(after, backup);
	assert.deepEqual(plain((await db.prepare('SELECT id, status FROM groups').all()).results), [{ id: 'g1', status: null }]);
	assert.equal((await db.prepare('PRAGMA integrity_check').first()).integrity_check, 'ok');
});
