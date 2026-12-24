import test from 'node:test';
import assert from 'node:assert/strict';
import { at, session } from './session.js';
import { tidy } from '../src/tidy.js';
import { addMonths, today } from '../public/dates.js';

const count = async (db, table) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;
const ago = (months, time = 'T09:00') => addMonths(today().slice(0, 7), -months) + '-01' + time;

test('sessions are deleted after six months, with everything in them', async () => {
	const { env: { DB: db }, jo, members: [sam], say, plan } = await session(4, ['Sam']);
	await say(sam, 'in');
	const { saved: recent } = await jo.post('sessions/save', plan);
	await db.prepare('UPDATE sessions SET starts_at = ? WHERE id <> ?').bind(ago(8), recent).run();
	await db.prepare('UPDATE sessions SET starts_at = ? WHERE id = ?').bind(ago(5), recent).run();
	await tidy(db);
	assert.deepEqual((await jo.me()).sessions.map(s => s.id), [recent]);
	assert.deepEqual((await db.prepare('SELECT session_id FROM rsvps').all()).results.map(r => r.session_id), [recent]);
	assert.equal(await count(db, 'changes'), 1);
	assert.equal(await count(db, 'members'), 2);
});

test('a vote is deleted six months after its last time', async () => {
	const { env: { DB: db }, jo } = await session(4, []);
	await jo.post('votes/save', { times: [at(3), at(4)] });
	const move = start => db.prepare('UPDATE time_options SET starts_at = ?1 WHERE starts_at = (SELECT MIN(starts_at) FROM time_options)').bind(start).run();
	await move(ago(8));
	await tidy(db);
	assert.equal((await jo.me()).votes.length, 1);
	await db.prepare('UPDATE time_options SET starts_at = ?').bind(ago(8)).run();
	await tidy(db);
	assert.equal((await jo.me()).votes.length, 0);
	assert.equal(await count(db, 'time_options'), 0);
});
