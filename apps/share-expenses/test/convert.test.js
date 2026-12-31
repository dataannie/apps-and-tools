import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';
import { convertLines } from '../src/convert.js';

async function trip() {
	const g = await group(), sam = await joined(g.env, g.code, 'Sam'), kat = await joined(g.env, g.code, 'Kat');
	const { me, members } = await g.jo.in(g.id, 'state'), idOf = n => members.find(m => m.name === n).id;
	return { ...g, sam, kat, joId: me.id, samId: idOf('Sam'), katId: idOf('Kat') };
}
const spend = (paidBy, members, extra) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 3000, split: { type: 'even', members }, ...extra });
const sum = by => Object.values(by ?? {}).reduce((a, b) => a + b, 0);
const total = r => Object.fromEntries(Object.entries(r.balances).map(([c, by]) => [c, sum(by)]));

/* Jo paid USD 30.00 and Sam paid AUD 10.00, shared by Jo and Sam */
async function mixed() {
	const t = await trip(), { jo, id, joId, samId } = t;
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { currency: 'USD' }));
	const r = await jo.do(id, 'expenses/save', spend(samId, [joId, samId], { amount: 1000 }));
	return { ...t, r };
}

test('converting moves every other currency into the chosen one', async () => {
	const { jo, id, joId, samId } = await mixed();
	const r = await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } });
	assert.deepEqual(r.balances.AUD, { [joId]: 2250 - 500, [samId]: -2250 + 500 });
	assert.ok(Object.values(r.balances.USD ?? {}).every(n => n === 0));
	assert.deepEqual(r.payments.map(p => [p.from, p.to, p.currency, p.amount]), [[samId, joId, 'AUD', 1750]]);
	assert.equal(r.conversions.length, 1);
	assert.deepEqual(r.conversions[0].rates, { USD: 1.5 });
	assert.equal(r.conversions[0].undo, true);
});

test('a conversion can go to any of the group currencies', async () => {
	const { jo, id, joId, samId } = await mixed();
	const r = await jo.do(id, 'conversions/save', { currency: 'JPY', rates: { USD: 100, AUD: 70 } });
	assert.deepEqual(r.balances.JPY, { [joId]: 1500 - 350, [samId]: -1500 + 350 });
});

test('converted balances add up exactly, even when rounding leaves a remainder', () => {
	const all = { USD: { a: 1000, b: -334, c: -333, d: -333 } };
	for (const rate of [1.5555, 0.0102, 1.2345678, 3]) {
		const lines = convertLines(all, 'AUD', { USD: rate });
		assert.equal(lines.reduce((n, l) => n + l.toAmount, 0), 0, `rate ${rate}`);
		for (const l of lines) assert.ok(Math.abs(l.toAmount - l.amount * rate) < 1, `rate ${rate}`);
	}
	assert.deepEqual(convertLines(all, 'AUD', { USD: 1.5555 }), convertLines(all, 'AUD', { USD: 1.5555 }), 'the same every time');
});

test('currencies with a different number of decimals convert by their smallest units', () => {
	const lines = convertLines({ JPY: { a: 3000, b: -3000 } }, 'AUD', { JPY: 0.0102 });
	assert.deepEqual(lines.map(l => [l.member, l.toAmount]), [['a', 3060], ['b', -3060]]);
});

test('a rate is needed for each currency that has a balance', async () => {
	const { jo, id } = await mixed();
	for (const rates of [undefined, {}, { USD: 0 }, { USD: -1 }, { USD: 'x' }]) {
		assert.equal((await jo.do(id, 'conversions/save', { currency: 'AUD', rates })).status, 400, JSON.stringify(rates));
	}
	assert.equal((await jo.do(id, 'conversions/save', { currency: 'GBP', rates: { USD: 1.5 } })).status, 400, 'not one of the group currencies');
});

test('there has to be something to convert', async () => {
	const { jo, id, joId, samId } = await trip();
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId]));
	assert.equal((await jo.do(id, 'conversions/save', { currency: 'AUD', rates: {} })).status, 409);
});

test('only organisers can convert or undo', async () => {
	const { jo, sam, id } = await mixed();
	assert.equal((await sam.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).status, 403);
	const [c] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	assert.equal((await sam.do(id, 'conversions/undo', { id: c.id })).status, 403);
	assert.equal((await jo.do(id, 'conversions/undo', { id: c.id })).conversions.length, 0);
	assert.equal((await jo.do(id, 'conversions/undo', { id: c.id })).status, 404);
});

test('undoing brings the balances back', async () => {
	const { jo, id, r: before } = await mixed();
	const [c] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	const r = await jo.do(id, 'conversions/undo', { id: c.id });
	assert.deepEqual(r.balances, before.balances);
	assert.deepEqual(r.payments, before.payments);
});

test('expenses added after converting keep their own currency, and undoing leaves them alone', async () => {
	const { jo, id, joId, samId } = await mixed();
	const [c] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	// In a new currency, in the converted one, and dated before the conversion
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { currency: 'JPY', amount: 4000 }));
	await jo.do(id, 'expenses/save', spend(samId, [joId, samId], { amount: 600 }));
	let r = await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { currency: 'USD', amount: 2000, date: '2020-01-01' }));
	assert.equal(r.balances.USD[joId], 1000, 'a USD expense dated earlier but entered later is not converted');
	assert.equal(r.balances.JPY[joId], 2000);
	assert.equal(r.balances.AUD[joId], 2250 - 500 - 300);
	assert.equal(r.expenses.filter(e => e.locked).length, 2, 'only the two before the conversion');
	r = await jo.do(id, 'conversions/undo', { id: c.id });
	assert.equal(r.balances.USD[joId], 1500 + 1000, 'the earlier USD balance is back, with the new one on top');
	assert.equal(r.balances.JPY[joId], 2000);
	assert.equal(r.balances.AUD[joId], -500 - 300);
	for (const [cur, by] of Object.entries(r.balances)) assert.equal(sum(by), 0, cur);
});

test('what was entered before a conversion is locked until it is undone', async () => {
	const { jo, sam, id, joId, samId } = await mixed();
	const before = await jo.do(id, 'payments/settle', { from: joId, to: samId, currency: 'AUD', amount: 500 });
	const lunch = before.expenses.find(e => e.currency === 'USD'), paid = before.settled[0];
	const [c] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	assert.equal((await jo.do(id, 'expenses/save', { ...spend(joId, [joId, samId]), id: lunch.id, currency: 'USD', amount: 4000 })).status, 409);
	assert.equal((await jo.do(id, 'expenses/delete', { id: lunch.id })).status, 409);
	assert.equal((await jo.do(id, 'payments/undo', { id: paid.id })).status, 409);
	await jo.do(id, 'conversions/undo', { id: c.id });
	assert.equal((await jo.do(id, 'expenses/delete', { id: lunch.id })).status, 200);
});

test('a conversion cannot be undone once a payment in its currency was marked after it', async () => {
	const { jo, id, samId, joId } = await mixed();
	let r = await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } });
	const [c] = r.conversions;
	r = await jo.do(id, 'payments/settle', { from: samId, to: joId, currency: 'AUD', amount: 1750 });
	assert.equal(r.conversions[0].undo, false);
	assert.equal((await jo.do(id, 'conversions/undo', { id: c.id })).status, 409);
	r = await jo.do(id, 'payments/undo', { id: r.settled[0].id });
	assert.equal(r.conversions[0].undo, true);
	assert.equal((await jo.do(id, 'conversions/undo', { id: c.id })).status, 200);
});

test('a payment in another currency after converting does not block undo', async () => {
	const { jo, id, samId, joId } = await mixed();
	const [c] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { currency: 'JPY', amount: 4000 }));
	await jo.do(id, 'payments/settle', { from: samId, to: joId, currency: 'JPY', amount: 2000 });
	assert.equal((await jo.do(id, 'conversions/undo', { id: c.id })).status, 200);
});

test('two conversions in a row: each covers what came before it, and the newest goes first', async () => {
	const { jo, id, joId, samId } = await mixed();
	const [c1] = (await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } })).conversions;
	await jo.do(id, 'expenses/save', spend(joId, [joId, samId], { currency: 'JPY', amount: 4000 }));
	let r = await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { JPY: 0.01 } });
	assert.equal(r.conversions.length, 2);
	assert.equal(r.balances.AUD[joId], 2250 - 500 + 2000);
	assert.equal(r.conversions.filter(c => c.undo).length, 1);
	assert.equal((await jo.do(id, 'conversions/undo', { id: c1.id })).status, 409);
	r = await jo.do(id, 'conversions/undo', { id: r.conversions[1].id });
	assert.equal(r.balances.JPY[joId], 2000);
	assert.equal(r.conversions[0].undo, true);
});

test('someone with a conversion behind them cannot be removed', async () => {
	const { jo, id, samId } = await mixed();
	await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } });
	assert.equal((await jo.do(id, 'members/remove', { id: samId })).status, 409);
});

test('converting is refused when the balances have moved since the phone showed them', async () => {
	const { jo, id, joId, samId } = await mixed();
	const seen = (await jo.in(id, 'state')).balances;
	await jo.do(id, 'expenses/save', spend(samId, [joId, samId], { amount: 400, key: 'moved-key-1' }));
	const r = await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 }, seen });
	assert.equal(r.status, 409);
	assert.equal(r.error, 'Balances changed. Try again.');
	assert.equal((await jo.in(id, 'state')).conversions.length, 0);
	const fresh = (await jo.in(id, 'state')).balances;
	assert.equal((await jo.do(id, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 }, seen: fresh })).status, 200);
});
