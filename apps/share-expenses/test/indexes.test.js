import test from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATIONS, migrate } from '../src/schema.js';
import { startDemo } from '../src/demo.js';
import { fakeD1 } from './d1.js';

const TABLES = `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'schema_versions' ORDER BY name`;

/* Every row of every table, so two databases can be compared */
async function snapshot(db) {
	const out = {};
	for (const { name } of (await db.prepare(TABLES).all()).results) out[name] = (await db.prepare(`SELECT * FROM ${name}`).all()).results.map(r => JSON.stringify(r)).sort();
	return out;
}

/* A database as it was before the indexes, holding sample groups with expenses, payments and a conversion */
async function before() {
	const db = fakeD1();
	await migrate(db, MIGRATIONS.slice(0, -1));
	await db.prepare('INSERT INTO people (id, name) VALUES (?, ?)').bind('p1', 'Jo').run();
	await startDemo(db, { APP_ENV: 'test' }, { person: { id: 'p1', name: 'Jo' } });
	const g = (await db.prepare(`SELECT id FROM groups WHERE name = 'Japan trip'`).first()).id, m = (await db.prepare('SELECT id FROM members WHERE group_id = ? LIMIT 1').bind(g).first()).id;
	await db.prepare(`INSERT INTO conversions (id, group_id, currency, rates, created_by, created_at) VALUES ('c1', ?, 'AUD', '{}', ?, 1)`).bind(g, m).run();
	await db.prepare(`INSERT INTO conversion_lines (conversion_id, member_id, currency, amount, to_amount) VALUES ('c1', ?, 'JPY', 1000, 10)`).bind(m).run();
	await db.prepare(`INSERT INTO app_sign_ins (token, person_id, admin) VALUES ('t1', 'p1', 0)`).run();
	await db.prepare(`INSERT INTO code_tries (client, wrong, last_at, wait_until) VALUES ('c', 1, ?, 0)`).bind(Date.now()).run();
	return db;
}

test('adding the indexes loses nothing', async () => {
	const db = await before(), backup = await snapshot(db);
	assert.ok(Object.values(backup).every(rows => rows.length > 0), 'every table has rows to lose');
	assert.equal(await migrate(db), MIGRATIONS.length);
	assert.deepEqual(await snapshot(db), backup);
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
