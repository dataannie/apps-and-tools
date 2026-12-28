import test from 'node:test';
import assert from 'node:assert/strict';
import { balances, payments } from '../public/balances.js';

const spend = (paidBy, amount, ids, bucket = 'AUD') => {
	const share = Math.floor(amount / ids.length), extra = amount - share * ids.length;
	return { paidBy, bucket, bucketAmount: amount, shares: ids.map((member, i) => ({ member, amount: share + (i < extra ? 1 : 0) })) };
};

test('whoever paid is owed what the others share', () => {
	assert.deepEqual(balances([spend('a', 3000, ['a', 'b', 'c'])]), { AUD: { a: 2000, b: -1000, c: -1000 } });
});

test('balances add up to nothing in every currency', () => {
	const all = balances([spend('a', 1001, ['a', 'b', 'c']), spend('b', 777, ['a', 'c']), spend('c', 50000, ['a', 'b'], 'JPY')]);
	for (const cur of Object.values(all)) assert.equal(Object.values(cur).reduce((s, n) => s + n, 0), 0);
	assert.deepEqual(Object.keys(all).sort(), ['AUD', 'JPY']);
});

test('a settled payment moves the balance from the payer to the person paid', () => {
	const e = [spend('a', 3000, ['a', 'b', 'c'])];
	assert.deepEqual(balances(e, [{ from: 'b', to: 'a', currency: 'AUD', amount: 1000 }]), { AUD: { a: 1000, b: 0, c: -1000 } });
});

test('payments clear everyone', () => {
	const all = balances([spend('a', 3000, ['a', 'b', 'c']), spend('b', 600, ['a', 'b', 'c'])]);
	const list = payments(all);
	assert.deepEqual(list.map(p => `${p.from}>${p.to}:${p.amount}`).sort(), ['b>a:600', 'c>a:1200']);
	const after = balances([spend('a', 3000, ['a', 'b', 'c']), spend('b', 600, ['a', 'b', 'c'])], list);
	assert.deepEqual(Object.values(after.AUD).filter(n => n !== 0), []);
});

test('an even debt and credit are matched with one payment', () => {
	const list = payments({ AUD: { a: 500, b: 300, c: -300, d: -500 } });
	assert.deepEqual(list.map(p => `${p.from}>${p.to}:${p.amount}`).sort(), ['c>b:300', 'd>a:500']);
});

test('a group of four needs at most three payments', () => {
	const list = payments({ AUD: { a: 700, b: 200, c: -400, d: -500 } });
	assert.ok(list.length <= 3);
	const net = {};
	for (const p of list) {
		net[p.from] = (net[p.from] ?? 0) - p.amount;
		net[p.to] = (net[p.to] ?? 0) + p.amount;
	}
	assert.deepEqual(net, { a: 700, b: 200, c: -400, d: -500 });
});

test('currencies are never mixed', () => {
	const list = payments({ AUD: { a: 100, b: -100 }, JPY: { a: -500, b: 500 } });
	assert.deepEqual(list, [{ from: 'b', to: 'a', currency: 'AUD', amount: 100 }, { from: 'a', to: 'b', currency: 'JPY', amount: 500 }]);
});

test('nothing is owed when everyone is square', () => {
	assert.deepEqual(payments({ AUD: { a: 0, b: 0 } }), []);
	assert.deepEqual(payments({}), []);
});
