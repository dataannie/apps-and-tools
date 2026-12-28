import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';

async function trip() {
	const g = await group(), sam = await joined(g.env, g.code, 'Sam'), kat = await joined(g.env, g.code, 'Kat');
	const { me, members } = await g.jo.in(g.id, 'state'), idOf = n => members.find(m => m.name === n).id;
	return { ...g, sam, kat, joId: me.id, samId: idOf('Sam'), katId: idOf('Kat') };
}
const spend = (paidBy, members, extra) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 3000, split: { type: 'even', members }, ...extra });

test('the group shows balances and the payments that clear them', async () => {
	const { jo, id, joId, samId, katId } = await trip();
	const r = await jo.do(id, 'expenses/save', spend(joId, [joId, samId, katId]));
	assert.deepEqual(r.balances, { AUD: { [joId]: 2000, [samId]: -1000, [katId]: -1000 } });
	assert.deepEqual(r.payments.map(p => [p.from, p.to, p.amount]).sort(), [[katId, joId, 1000], [samId, joId, 1000]].sort());
	assert.deepEqual(r.settled, []);
});

test('currencies are settled separately', async () => {
	const { jo, id, joId, samId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 1000 }));
	const r = await jo.do(id, 'expenses/save', spend(samId, [joId, samId], { amount: 4000, currency: 'JPY' }));
	assert.deepEqual(r.payments.map(p => [p.from, p.to, p.currency, p.amount]).sort(), [[joId, samId, 'JPY', 2000], [samId, joId, 'AUD', 500]].sort());
});

test('a payment can be marked settled and then undone', async () => {
	const { jo, sam, id, joId, samId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 1000 }));
	const pay = { from: samId, to: joId, currency: 'AUD', amount: 500 };
	let r = await sam.do(id, 'payments/settle', pay);
	assert.deepEqual(r.payments, []);
	assert.equal(r.settled.length, 1);
	assert.deepEqual(Object.values(r.balances.AUD), [0, 0]);
	r = await jo.do(id, 'payments/undo', { id: r.settled[0].id });
	assert.deepEqual(r.payments.map(p => p.amount), [500]);
	assert.deepEqual(r.settled, []);
});

test('only a payment that is still owed can be settled', async () => {
	const { jo, id, joId, samId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 1000 }));
	for (const bad of [{ amount: 400 }, { amount: 600 }, { from: joId, to: samId }, { currency: 'JPY' }]) {
		assert.equal((await jo.do(id, 'payments/settle', { from: samId, to: joId, currency: 'AUD', amount: 500, ...bad })).status, 409, JSON.stringify(bad));
	}
});

test('only the people in a payment, or an organiser, can settle or undo it', async () => {
	const { jo, sam, kat, id, joId, samId, katId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 1000 }));
	const pay = { from: samId, to: joId, currency: 'AUD', amount: 500 };
	assert.equal((await kat.do(id, 'payments/settle', pay)).status, 403);
	const [done] = (await sam.do(id, 'payments/settle', pay)).settled;
	assert.equal((await kat.do(id, 'payments/undo', { id: done.id })).status, 403);
	assert.equal((await jo.do(id, 'payments/undo', { id: done.id })).settled.length, 0);
	assert.equal((await jo.do(id, 'payments/undo', { id: done.id })).status, 404);
	assert.equal((await jo.do(id, 'payments/settle', pay)).status, 200);
});

test('someone in a settled payment cannot be removed', async () => {
	const { jo, sam, id, joId, samId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 1000 }));
	await sam.do(id, 'payments/settle', { from: samId, to: joId, currency: 'AUD', amount: 500 });
	assert.equal((await jo.do(id, 'members/remove', { id: samId })).status, 409);
});

test('a converted expense is owed in the home currency', async () => {
	const { jo, id, joId, samId } = await trip();
	const r = await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { amount: 30000, currency: 'JPY', convert: true, homeAmount: 30240 }));
	assert.deepEqual(r.payments.map(p => [p.currency, p.amount]), [['AUD', 15120]]);
});
