import test from 'node:test';
import assert from 'node:assert/strict';
import { phone } from './phone.js';
import { day, session } from './session.js';

const add = (p, id, body) => p.post('players/add', { session: id, ...body });

test('each guest takes one spot and can be pending separately from their host', async () => {
	const { id, members: [sam], say, now } = await session(2, ['Sam']);
	assert.equal((await add(sam, id, { guest: true })).error, 'Sign up before you add a guest');
	await say(sam, 'in');
	assert.equal((await add(sam, id, { guest: true })).saved, 'in');
	assert.equal((await add(sam, id, { guest: true })).saved, 'pending');
	const r = await now();
	assert.deepEqual([r.in, r.pending], [['Sam', 'Sam guest'], ['Sam guest']]);
});

test('guests leave when their host does, and are not listed as out', async () => {
	const { id, jo, members: [sam, kat], say, now } = await session(3, ['Sam', 'Kat']);
	for (const p of [sam, kat]) {
		await say(p, 'in');
		await add(p, id, { guest: true });
	}
	await say(sam, 'out');
	let r = await now();
	assert.deepEqual([r.in, r.pending, r.out], [['Kat'], ['Kat guest'], ['Sam']]);
	assert.equal(r.s.changes[0], 'Sam is out with their guest');
	await jo.post('players/remove', { rsvp: r.s.players[0].rsvp });
	r = await now();
	assert.deepEqual([r.in, r.pending], [[], []]);
	assert.equal(r.s.changes[0], 'Jo removed Kat with their guest');
	// Coming back doesn't bring the guest back
	await say(sam, 'in');
	assert.deepEqual((await now()).in, ['Sam']);
});

test('any member can add another member, once', async () => {
	const { id, members: [sam, kat], say, now } = await session(1, ['Sam', 'Kat']);
	assert.equal((await add(sam, id, { member: kat.id })).saved, 'in');
	assert.equal((await add(sam, id, { member: kat.id })).error, 'Kat is already signed up');
	assert.equal((await now()).s.changes[0], 'Sam added Kat');
	await say(kat, 'out');
	assert.equal((await add(sam, id, { member: kat.id })).saved, 'in');
	assert.deepEqual((await now()).out, []);
	assert.equal((await add(sam, id, { member: 'x' })).status, 404);
});

test('anyone can add someone new, who joins the group too', async () => {
	const { id, jo, members: [sam], now } = await session(4, ['Sam']);
	assert.equal((await add(sam, id, { name: 'Max' })).saved, 'in');
	assert.equal((await add(jo, id, { name: ' Lee ' })).saved, 'in');
	assert.equal((await add(jo, id, { name: 'sam' })).error, 'That name is already taken');
	assert.deepEqual((await now()).in, ['Max', 'Lee']);
	assert.ok((await sam.me()).names.some(n => n.name === 'Lee'));
});

test('members can remove their own guests and nobody else', async () => {
	const { env, id, members: [sam, kat], say, now } = await session(4, ['Sam', 'Kat']);
	for (const p of [sam, kat]) {
		await say(p, 'in');
		await add(p, id, { guest: true });
	}
	const { s } = await now(), [samIn, samGuest, katIn, katGuest] = s.players;
	const remove = (p, x) => p.post('players/remove', { rsvp: x.rsvp });
	for (const x of [samIn, katIn, katGuest]) assert.equal((await remove(sam, x)).status, 403);
	assert.equal((await remove(phone(env), samGuest)).status, 401);
	assert.equal((await remove(sam, samGuest)).status, 200);
	assert.equal((await remove(sam, samGuest)).status, 404);
	const r = await now();
	assert.deepEqual(r.in, ['Sam', 'Kat', 'Kat guest']);
	assert.equal(r.s.changes[0], 'Sam removed a guest');
});

test('organisers can correct the players after a session, until the cost is finalised', async () => {
	const { env, id, jo, members: [sam], say, now } = await session(4, ['Sam']);
	await say(sam, 'in');
	await env.DB.prepare('UPDATE sessions SET starts_at = ?').bind(day(-1) + 'T09:00').run();
	assert.equal((await add(sam, id, { guest: true })).error, 'That session has finished');
	assert.equal((await add(jo, id, { member: (await jo.me()).me.id })).status, 200);
	const { s } = await now();
	assert.equal((await jo.post('players/remove', { rsvp: s.players[0].rsvp })).status, 200);
	assert.deepEqual((await now()).in, ['Jo']);
	await env.DB.prepare('UPDATE sessions SET finalised = 1').run();
	assert.equal((await jo.post('players/remove', { rsvp: s.players[1].rsvp })).error, 'The cost has been finalised');
});

test('only organisers get the recent changes, latest five first', async () => {
	const { members: [sam], say, now } = await session(4, ['Sam']);
	for (const a of ['in', 'out', 'in', 'out', 'in', 'out']) await say(sam, a);
	assert.deepEqual((await now()).s.changes, ['Sam is out', 'Sam is in', 'Sam is out', 'Sam is in', 'Sam is out']);
	assert.equal((await sam.me()).sessions[0].changes, undefined);
});
