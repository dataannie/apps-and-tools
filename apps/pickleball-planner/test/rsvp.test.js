import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';
import { addDays, today } from '../public/dates.js';

const day = n => addDays(today(), n), names = list => list.map(p => p.name);

/* Jo's group with a session, and people who have joined the group */
async function session(limit, people) {
	const { env, jo } = await group();
	const { saved: venue } = await jo.post('venues/save', { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25, notice: 36 });
	const plan = { venue, start: day(10) + 'T09:00', hours: 2, courts: 2, limit, rate: 25, by: day(7) };
	const { saved: id } = await jo.post('sessions/save', plan);
	const members = [];
	for (const n of people) members.push(await join(env, n));
	const say = (p, answer) => p.post('rsvp', { session: id, answer });
	const now = async () => {
		const [s] = (await jo.me()).sessions;
		return { in: names(s.players), pending: names(s.pending), out: names(s.out), s };
	};
	return { env, jo, id, plan, members, say, now, resize: n => jo.post('sessions/save', { ...plan, id, limit: n }) };
}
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
	assert.equal((await jo.post('players/approve', { rsvp: s.players[0].rsvp })).status, 404);
	await env.DB.prepare('UPDATE sessions SET finalised = 1 WHERE id = ?').bind(id).run();
	assert.equal((await say(a, 'out')).error, 'The cost has been finalised');
	await env.DB.prepare('UPDATE sessions SET finalised = 0, starts_at = ?').bind(day(-1) + 'T09:00').run();
	assert.equal((await say(a, 'out')).error, 'That session has finished');
});
