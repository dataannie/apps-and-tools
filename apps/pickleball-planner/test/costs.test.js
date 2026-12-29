import test from 'node:test';
import assert from 'node:assert/strict';
import { session, guest } from './session.js';
import { current, payers, quote, share, total, unpaid } from '../public/costs.js';

const player = (id, more) => ({ rsvp: id + Math.random(), id, name: id.toUpperCase(), guest: false, ...more });
const example = more => ({ courts: 2, hours: 2, rate: 25, perPlayer: false, limit: 12, by: '2020-01-01', finalised: true, paid: [], players: [], late: [], ...more });
const crowd = n => Array.from({ length: n }, (_, i) => player('p' + i));

test('$100 split between 12 is $8.35 each', () => {
	const s = example({ players: crowd(12) });
	assert.deepEqual([total(s), share(s)], [10000, 835]);
	assert.equal(share(example({ players: crowd(10) })), 1000);
	assert.equal(share(example()), 0);
	assert.equal(total(example({ rate: 28.35, hours: 2.5, courts: 3 })), 21263);
});

test('the price is for a full session until RSVPs close, then the real split', () => {
	const open = { by: '2999-01-01', finalised: false, players: crowd(4) };
	assert.equal(quote(example(open)), 835);
	assert.equal(quote(example({ ...open, limit: 2 })), 2500);
	assert.equal(quote(example({ ...open, by: '2020-01-01' })), 2500);
});

test('until RSVPs close, there is a price with the players so far too', () => {
	const open = { by: '2999-01-01', finalised: false };
	assert.equal(current(example({ ...open, players: crowd(4) })), 2500);
	assert.equal(current(example({ ...open, players: crowd(12) })), 0);
	assert.equal(current(example(open)), 0);
	assert.equal(current(example({ ...open, by: '2020-01-01', players: crowd(4) })), 0);
});

test('without an RSVP date, the split is final once the session is over', () => {
	const s = { by: '', finalised: false, players: crowd(4) };
	assert.equal(quote(example({ ...s, start: '2999-01-02T09:00' })), 835);
	assert.equal(quote(example({ ...s, start: '2020-01-02T09:00' })), 2500);
});

test('a price per player stays the same however many play', () => {
	const each = { rate: 7.52, perPlayer: true }, late = [player('c', { released: '' }), player('d', { released: 'filled' })];
	for (const players of [[], crowd(1), crowd(12)]) {
		assert.deepEqual([share, quote, current].map(f => f(example({ ...each, players, by: '2999-01-01', finalised: false }))), [752, 752, 0]);
	}
	const s = example({ ...each, players: [player('a'), player('a', { guest: true })], late });
	assert.deepEqual(payers(s).map(p => [p.id, p.amount]), [['a', 1504], ['c', 752]]);
	assert.equal(total(s), 2256);
});

test('without a player limit, the price is for the players so far', () => {
	const s = example({ limit: null, by: '2999-01-01', finalised: false, players: crowd(4) });
	assert.deepEqual([quote(s), current(s)], [2500, 0]);
});

test('a session without a cost has nothing to split or finalise', async () => {
	assert.equal(share(example({ rate: null, players: crowd(4) })), 0);
	const { id, jo, plan, members: [sam], say, now, close } = await session(4, ['Sam']);
	await say(sam, 'in');
	await jo.post('sessions/save', { ...plan, id, rate: '' });
	await close();
	assert.equal((await jo.post('sessions/finalise', { session: id, finalised: true })).error, 'This session has no cost');
	await jo.post('sessions/cancel', { session: id, reason: '', split: true });
	const { s } = await now();
	assert.deepEqual([s.cancelled, s.finalised], [true, false]);
});

test('someone who drops out before there is a cost owes nothing once one is added', async () => {
	const { id, jo, plan, members: [sam], say, now, close } = await session(4, ['Sam']);
	await say(sam, 'in');
	await jo.post('sessions/save', { ...plan, id, rate: '' });
	await close();
	await say(sam, 'out');
	await jo.post('sessions/save', { ...plan, id, rate: 10, perPlayer: true });
	assert.deepEqual([(await now()).late, (await now()).out], [[], ['Sam']]);
});

test('hosts pay for guests, and only late dropouts who still owe pay', () => {
	const s = example({
		players: [player('a'), player('a', { guest: true }), player('b')], paid: ['b'],
		late: [player('c', { released: '' }), player('d', { released: 'filled' }), player('e', { released: 'waived' })],
	});
	assert.deepEqual(payers(s).map(p => [p.id, p.shares, p.amount, p.paid]), [['a', 2, 5000, false], ['b', 1, 2500, true], ['c', 1, 2500, false]]);
	assert.deepEqual(unpaid(s).map(p => p.id), ['a', 'c']);
});

test('an organiser finalises the cost once RSVPs close, ticks off payments and can reopen it', async () => {
	const { env, id, jo, members: [sam, kat], say, now, close } = await session(4, ['Sam', 'Kat']);
	const set = finalised => jo.post('sessions/finalise', { session: id, finalised }), pay = (p, paid) => jo.post('sessions/paid', { session: id, member: p.id, paid });
	await say(sam, 'in');
	await guest(env, id, sam);
	assert.equal((await set(true)).error, 'Finalise after RSVPs close');
	assert.equal((await pay(sam, true)).status, 409);
	await close();
	await set(true);
	await pay(sam, true);
	assert.equal((await pay(kat, true)).status, 409);
	let { s } = await now();
	assert.deepEqual([s.finalised, s.paid, s.changes[0]], [true, [sam.id], 'Jo finalised the cost']);
	assert.deepEqual(payers(s).map(p => [p.name, p.amount, p.paid]), [['Sam', 10000, true]]);
	assert.equal((await say(kat, 'in')).error, 'The cost has been finalised');
	await pay(sam, false);
	await set(false);
	({ s } = await now());
	assert.deepEqual([s.finalised, s.paid], [false, []]);
	assert.equal((await env.DB.prepare('SELECT SUM(paid) AS n FROM rsvps').first()).n, 0);
});

test('a member cannot change the cost', async () => {
	const { id, members: [sam], say, close } = await session(4, ['Sam']);
	await say(sam, 'in');
	await close();
	assert.equal((await sam.post('sessions/finalise', { session: id, finalised: true })).status, 403);
	assert.equal((await sam.post('sessions/paid', { session: id, member: sam.id, paid: true })).status, 403);
});

test('a cost with nobody to pay it cannot be finalised', async () => {
	const { id, jo, close } = await session(4, []);
	await close();
	assert.equal((await jo.post('sessions/finalise', { session: id, finalised: true })).error, 'Nobody to split the cost with');
});
