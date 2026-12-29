import test from 'node:test';
import assert from 'node:assert/strict';
import { at, session } from './session.js';

test('organisers see the latest 5 changes to each session, newest first', async () => {
	const { env, jo, id, plan } = await session(4, []);
	const { saved: other } = await jo.post('sessions/save', { ...plan, ...at(12) });
	for (const n of [1, 2, 3, 4, 5, 6]) for (const s of [id, other])
		await env.DB.prepare('INSERT INTO changes (session_id, description) VALUES (?, ?)').bind(s, `${s === id ? 'first' : 'other'} ${n}`).run();
	const { sessions } = await jo.me(), changes = which => sessions.find(s => s.id === which).changes;
	assert.deepEqual(changes(id), ['first 6', 'first 5', 'first 4', 'first 3', 'first 2']);
	assert.deepEqual(changes(other), ['other 6', 'other 5', 'other 4', 'other 3', 'other 2']);
});

test('unsent scores are found with the index', async () => {
	const { env } = await session(4, []);
	const { results } = await env.DB.prepare('EXPLAIN QUERY PLAN SELECT id FROM hosted_scores WHERE hosted_id = ? ORDER BY rowid').bind('x').all();
	assert.match(results.map(r => r.detail).join(), /hosted_scores_hosted/);
});
