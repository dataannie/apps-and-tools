import { forgetRates } from '../src/rates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';

async function trip() {
	forgetRates();
	const g = await group(), sam = await joined(g.env, g.code, 'Sam');
	const { me, members } = await g.jo.in(g.id, 'state');
	return { ...g, sam, joId: me.id, samId: members.find(m => m.name === 'Sam').id };
}
const dinner = (joId, samId, extra) => ({ title: 'Dinner', category: 'Food', date: '2027-01-02', paidBy: joId, amount: 30000, split: { type: 'even', members: [joId, samId] }, ...extra });

test('an expense is in the group currency unless said otherwise', async () => {
	const { jo, id, joId, samId } = await trip();
	const [e] = (await jo.do(id, 'expenses/save', dinner(joId, samId, { amount: 1000 }))).expenses;
	assert.deepEqual([e.currency, e.bucket, e.bucketAmount, e.rate], ['AUD', 'AUD', 1000, null]);
});

test('a foreign expense can stay in its own currency', async () => {
	const { jo, id, joId, samId } = await trip();
	const [e] = (await jo.do(id, 'expenses/save', dinner(joId, samId, { currency: 'JPY' }))).expenses;
	assert.deepEqual([e.currency, e.amount, e.bucket, e.bucketAmount, e.rate], ['JPY', 30000, 'JPY', 30000, null]);
	assert.deepEqual(e.shares.map(s => s.amount), [15000, 15000]);
});

test('a foreign expense can be converted with a typed home amount', async () => {
	const { jo, id, joId, samId } = await trip();
	const [e] = (await jo.do(id, 'expenses/save', dinner(joId, samId, { currency: 'JPY', convert: true, homeAmount: 30240 }))).expenses;
	assert.deepEqual([e.currency, e.amount, e.bucket, e.bucketAmount], ['JPY', 30000, 'AUD', 30240]);
	assert.ok(Math.abs(e.rate - 0.01008) < 1e-9);
	assert.deepEqual(e.shares.map(s => s.amount), [15120, 15120]);
});

test('an odd converted amount still adds up', async () => {
	const { jo, id, joId, samId } = await trip();
	const [e] = (await jo.do(id, 'expenses/save', dinner(joId, samId, { currency: 'USD', convert: true, homeAmount: 3001 }))).expenses;
	assert.deepEqual(e.shares.map(s => s.amount), [1501, 1500]);
});

test('converting needs a home amount, and the currency must be known', async () => {
	const { jo, id, joId, samId } = await trip();
	for (const extra of [{ currency: 'JPY', convert: true }, { currency: 'JPY', convert: true, homeAmount: 0 }, { currency: 'JPY', convert: true, homeAmount: 1.5 }, { currency: 'XXX' }]) {
		assert.equal((await jo.do(id, 'expenses/save', dinner(joId, samId, extra))).status, 400, JSON.stringify(extra));
	}
});

test('exact amounts for a converted expense add up to the home amount', async () => {
	const { jo, id, joId, samId } = await trip();
	const body = dinner(joId, samId, { currency: 'JPY', convert: true, homeAmount: 30000, split: { type: 'exact', shares: { [joId]: 20000, [samId]: 10000 } } });
	assert.equal((await jo.do(id, 'expenses/save', body)).status, 200);
	assert.equal((await jo.do(id, 'expenses/save', { ...body, split: { type: 'exact', shares: { [joId]: 20000, [samId]: 10000 + 1 } } })).status, 400);
});

test('changing an expense back to the home currency clears its conversion', async () => {
	const { jo, id, joId, samId } = await trip();
	const eid = (await jo.do(id, 'expenses/save', dinner(joId, samId, { currency: 'JPY', convert: true, homeAmount: 30240 }))).expenses[0].id;
	const [e] = (await jo.do(id, 'expenses/save', { ...dinner(joId, samId, { amount: 1000 }), id: eid })).expenses;
	assert.deepEqual([e.currency, e.bucket, e.rate], ['AUD', 'AUD', null]);
});

test('the rate comes from the rate service', async t => {
	const { jo, id } = await trip();
	const calls = [];
	t.mock.method(globalThis, 'fetch', async url => (calls.push(String(url)), Response.json({ date: '2027-01-02', base: 'JPY', quote: 'AUD', rate: 0.0102 })));
	assert.deepEqual(await jo.in(id, 'rate?from=JPY&to=AUD'), { status: 200, rate: 0.0102, date: '2027-01-02' });
	assert.match(calls[0], /v2\/rate\/JPY\/AUD/);
});

test('a missing rate says so, so the amount can be typed', async t => {
	const { jo, id } = await trip();
	t.mock.method(globalThis, 'fetch', async () => Response.json({ status: 422, message: 'invalid currency' }, { status: 422 }));
	assert.equal((await jo.in(id, 'rate?from=VND&to=AUD')).status, 502);
	t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
	assert.equal((await jo.in(id, 'rate?from=JPY&to=AUD')).status, 502);
	assert.equal((await jo.in(id, 'rate?from=JPY&to=JPY')).status, 400);
	assert.equal((await jo.in(id, 'rate?from=XXX&to=AUD')).status, 400);
});

test('rates are for members only', async () => {
	const { env, id } = await trip();
	const { phone } = await import('./phone.js');
	assert.equal((await phone(env).in(id, 'rate?from=JPY&to=AUD')).status, 401);
});
