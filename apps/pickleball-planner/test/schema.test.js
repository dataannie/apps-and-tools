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
		'changes', 'code_tries', 'hosted', 'hosted_scores', 'members', 'place_searches', 'rsvps', 'schema_versions', 'sessions', 'settings', 'sign_ins', 'time_options', 'venues', 'votes',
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
