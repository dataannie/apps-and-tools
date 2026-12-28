import { test } from 'node:test';
import assert from 'node:assert/strict';
import { group, phone, setup } from './phone.js';

const make = (extra = {}) => ({ name: 'Trip', currency: 'AUD', me: 'Jo', ...extra });

test('a group gets the default icon when none is given', async () => {
	const jo = phone(setup());
	const { id } = await jo.create(make());
	assert.equal((await jo.in(id, 'state')).group.emoji, '💸');
});

test('the icon can be any single emoji, including flags and joined ones', async () => {
	for (const emoji of ['🗾', '🇯🇵', '👨‍👩‍👧', '🏖️', '1️⃣']) {
		const jo = phone(setup());
		const { id } = await jo.create(make({ emoji }));
		assert.equal((await jo.in(id, 'state')).group.emoji, emoji);
	}
});

test('anything that is not one emoji is refused', async () => {
	const jo = phone(setup());
	for (const emoji of ['a', 'ab', '🗾🏖️', '😀 x', ' ', 5, {}]) assert.equal((await jo.create(make({ emoji }))).status, 400, String(emoji));
});

test('a group starts with its main currency and the ones chosen', async () => {
	const jo = phone(setup());
	const { id } = await jo.create(make({ currencies: ['JPY', 'XXX', 'AUD', 'JPY'] }));
	assert.deepEqual((await jo.in(id, 'state')).group.currencies, ['AUD', 'JPY']);
});

test('an expense can only use the group currencies', async () => {
	const { jo, id } = await group();
	const state = await jo.in(id, 'state');
	const body = cur => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy: state.me.id, amount: 1000, currency: cur, split: { type: 'even', members: [state.me.id] } });
	assert.equal((await jo.do(id, 'expenses/save', body('JPY'))).status, 200);
	assert.equal((await jo.do(id, 'expenses/save', body('EUR'))).status, 400);
});

test('an organiser changes the currencies, but not one that an expense uses', async () => {
	const { jo, id } = await group();
	const me = (await jo.in(id, 'state')).me.id;
	let r = await jo.do(id, 'currencies/save', { currencies: ['EUR'] });
	assert.deepEqual(r.group.currencies, ['AUD', 'EUR']);
	await jo.do(id, 'expenses/save', { title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy: me, amount: 1000, currency: 'EUR', split: { type: 'even', members: [me] } });
	r = await jo.do(id, 'currencies/save', { currencies: ['USD'] });
	assert.equal(r.status, 409);
	assert.match(r.error, /EUR/);
});

test('only an organiser changes the currencies', async () => {
	const { env, jo, id, code } = await group();
	const sam = phone(env, '3.3.3.3');
	await sam.join({ code, name: 'Sam' });
	assert.equal((await sam.do(id, 'currencies/save', { currencies: ['USD'] })).status, 403);
});

test('an older group without a currency list uses its main currency', async () => {
	const { env, jo, id } = await group();
	await env.DB.prepare("UPDATE groups SET currencies = ''").run();
	assert.deepEqual((await jo.in(id, 'state')).group.currencies, ['AUD']);
});
