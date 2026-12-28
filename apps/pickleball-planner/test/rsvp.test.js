import test from 'node:test';
import assert from 'node:assert/strict';
import { join, phone } from './phone.js';
import { day, session } from './session.js';

const letters = n => [...'ABCDEFGHIJKLM'].slice(0, n);

test('with a limit of 12, the 13th person goes to Pending', async () => {
	const { members, say, now } = await session(12, letters(13));
	for (const m of members) await say(m, 'in');
	const r = await now();
	assert.deepEqual([r.in, r.pending], [letters(12), ['M']]);
});

test("two people taking the last spot at once can't both be confirmed", async () => {
	const { members, say, now } = await session(1, ['Sam', 'Kat']);
	await Promise.all(members.map(m => say(m, 'in')));
	const r = await now();
	assert.deepEqual([r.in.length, r.pending.length], [1, 1]);
});

test('raising the limit moves nobody until an organiser approves them', async () => {
	const { jo, members: [a, b, c, d], say, now, resize } = await session(1, letters(4));
	for (const m of [a, b, c]) await say(m, 'in');
	await resize(3);
	let r = await now();
	assert.deepEqual([r.in, r.pending], [['A'], ['B', 'C']]);
	// Someone new waits behind the people already pending
	await say(d, 'in');
	assert.deepEqual((await now()).pending, ['B', 'C', 'D']);
	for (const p of [r.s.pending[1], r.s.pending[0]]) assert.equal((await jo.post('players/approve', { rsvp: p.rsvp })).status, 200);
	r = await now();
	assert.deepEqual([r.in, r.pending], [['A', 'C', 'B'], ['D']]);
	assert.equal((await jo.post('players/approve', { rsvp: r.s.pending[0].rsvp })).error, 'There are no spots left');
});

test('lowering the limit removes nobody', async () => {
	const { members, say, now, resize } = await session(3, letters(3));
	for (const m of members) await say(m, 'in');
	await resize(1);
	assert.deepEqual((await now()).in, letters(3));
});

test('dropping out frees the spot, but pending players wait for approval', async () => {
	const { members: [a, b], say, now } = await session(1, letters(2));
	await say(a, 'in');
	await say(b, 'in');
	await say(a, 'out');
	let r = await now();
	assert.deepEqual([r.in, r.pending, r.out], [[], ['B'], ['A']]);
	await say(a, 'in');
	r = await now();
	assert.deepEqual([r.in, r.pending, r.out], [[], ['B', 'A'], []]);
});

test('the same answer again keeps its place and is logged once', async () => {
	const { env, members: [a, b], say, now } = await session(2, letters(2));
	await say(a, 'in');
	await say(b, 'in');
	await say(a, 'in');
	assert.deepEqual((await now()).in, ['A', 'B']);
	assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM changes WHERE description = 'A is in'").first()).n, 1);
});

test('someone who was never in can say they are out', async () => {
	const { members: [a], say, now } = await session(2, letters(1));
	await say(a, 'out');
	assert.deepEqual((await now()).out, ['A']);
});

test('clearing an answer frees the spot and takes the player off every list', async () => {
	const { members: [a, b, c], say, now } = await session(1, letters(3));
	await say(a, 'in');
	await say(b, 'in');
	await say(c, 'out');
	for (const m of [a, b, c]) assert.equal((await say(m, '')).status, 200);
	const r = await now();
	assert.deepEqual([r.in, r.pending, r.out, r.late], [[], [], [], []]);
	assert.equal(r.s.changes[0], 'C cleared their RSVP');
	// Clearing again changes nothing
	await say(c, '');
	assert.equal((await now()).s.changes.filter(t => t === 'C cleared their RSVP').length, 1);
	await say(b, 'in');
	assert.deepEqual((await now()).in, ['B']);
});

test('only organisers approve, and only the group can answer', async () => {
	const { env, id, jo, members: [a, b], say, now, resize } = await session(1, letters(2)), stranger = phone(env);
	await say(a, 'in');
	await say(b, 'in');
	await resize(2);
	const { s } = await now();
	assert.equal((await b.post('players/approve', { rsvp: s.pending[0].rsvp })).status, 403);
	assert.equal((await say(stranger, 'in')).status, 401);
	assert.equal((await say(a, 'maybe')).status, 400);
	assert.equal((await a.post('rsvp', { session: 'x', answer: 'in' })).status, 404);
	assert.equal((await jo.post('players/approve', { rsvp: s.players[0].rsvp })).status, 409);
	await env.DB.prepare('UPDATE sessions SET finalised = 1 WHERE id = ?').bind(id).run();
	assert.equal((await say(a, 'out')).error, 'The cost has been finalised');
	await env.DB.prepare('UPDATE sessions SET finalised = 0, starts_at = ?').bind(day(-1) + 'T09:00').run();
	assert.equal((await say(a, 'out')).error, 'That session has finished');
});

test('without a limit, everyone who joins is In', async () => {
	const { env, id, jo, plan, members, say, now, resize } = await session('', ['Sam', 'Kat', 'Lee']), [sam, kat, lee] = members;
	for (const p of members) await say(p, 'in');
	assert.deepEqual([(await now()).in, (await now()).s.limit], [['Sam', 'Kat', 'Lee'], null]);
	await resize(3);
	const priya = await join(env, 'Priya');
	await say(priya, 'in');
	assert.deepEqual((await now()).pending, ['Priya']);
	await resize('');
	await say(await join(env, 'Ash'), 'in');
	const { s } = await now();
	assert.deepEqual([s.players.length, s.pending.length], [4, 1]);
	await jo.post('players/approve', { rsvp: s.pending[0].rsvp });
	assert.deepEqual((await now()).in, ['Sam', 'Kat', 'Lee', 'Ash', 'Priya']);
});
