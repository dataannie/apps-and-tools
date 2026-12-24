import test from 'node:test';
import assert from 'node:assert/strict';
import { at, session } from './session.js';
import { payers } from '../public/costs.js';

test('a cancelled session is kept with its reason, and nobody owes anything', async () => {
	const { id, jo, members: [sam], say, now } = await session(4, ['Sam']);
	await say(sam, 'in');
	assert.equal((await sam.post('sessions/cancel', { session: id })).status, 403);
	await jo.post('sessions/cancel', { session: id, reason: '  Weather ' });
	const { s } = await now();
	assert.deepEqual([s.cancelled, s.reason, s.finalised, s.players.length, s.changes[0]], [true, 'Weather', false, 1, 'Jo cancelled the session']);
	assert.equal((await say(sam, 'out')).status, 404);
	assert.equal((await jo.post('sessions/cancel', { session: id })).status, 409);
});

test('a cancelled session can be restored', async () => {
	const { id, jo, members: [sam], say, now } = await session(4, ['Sam']);
	await say(sam, 'in');
	await jo.post('sessions/cancel', { session: id, reason: 'Weather', split: true });
	assert.equal((await sam.post('sessions/restore', { session: id })).status, 403);
	await jo.post('sessions/restore', { session: id });
	const { s, in: players } = await now();
	assert.deepEqual([s.cancelled, s.reason, s.finalised, players], [false, '', false, ['Sam']]);
	assert.equal((await jo.post('sessions/restore', { session: id })).status, 409);
});

test('the cost can still be split between the players who were in', async () => {
	const { id, jo, members: [sam], say, now } = await session(4, ['Sam', 'Kat']);
	await say(sam, 'in');
	await jo.post('sessions/cancel', { session: id, split: true });
	const { s } = await now();
	assert.deepEqual(payers(s).map(p => [p.name, p.amount]), [['Sam', 10000]]);
	await jo.post('sessions/paid', { session: id, member: sam.id, paid: true });
	assert.deepEqual((await now()).s.paid, [sam.id]);
});

test('with nobody in, there is nothing to split', async () => {
	const { id, jo, now } = await session(4, []);
	await jo.post('sessions/cancel', { session: id, split: true });
	assert.equal((await now()).s.finalised, false);
});

test('a cancelled vote is removed with its answers', async () => {
	const { env, jo, members: [sam] } = await session(4, ['Sam']);
	const { saved: vote, votes: [v] } = await jo.post('votes/save', { times: [at(5), at(6)] });
	await sam.post('votes/answer', { time: v.times[0].id, answer: 'yes' });
	assert.equal((await sam.post('votes/cancel', { vote })).status, 403);
	assert.deepEqual((await jo.post('votes/cancel', { vote })).votes, []);
	assert.equal((await env.DB.prepare('SELECT (SELECT COUNT(*) FROM votes) + (SELECT COUNT(*) FROM time_options) AS n').first()).n, 0);
	assert.equal((await jo.me()).sessions.length, 1);
});

test('an organiser can delete any session, with everything in it', async () => {
	const { id, env, jo, members: [sam], say, plan } = await session(4, ['Sam']);
	await say(sam, 'in');
	const { saved: other } = await jo.post('sessions/save', plan);
	assert.equal((await sam.post('sessions/delete', { session: id })).status, 403);
	await jo.post('sessions/cancel', { session: id, split: true });
	assert.deepEqual((await jo.post('sessions/delete', { session: id })).sessions.map(s => s.id), [other]);
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM rsvps WHERE session_id = ?').bind(id).first()).n, 0);
	assert.equal((await jo.post('sessions/delete', { session: id })).status, 404);
	const { saved: vote } = await jo.post('votes/save', { times: [at(3), at(4)] });
	assert.equal((await jo.post('sessions/delete', { session: vote })).status, 404);
});
