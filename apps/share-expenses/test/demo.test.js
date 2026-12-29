import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phone, setup } from './phone.js';
import { balances } from '../public/balances.js';

const testEnv = () => ({ ...setup(), APP_ENV: 'test' });
const DAY = 86400000;

/* A signed-in phone that loads the sample groups */
async function visitor(env, ip = '1.1.1.1', me = 'Annie') {
	const p = phone(env, ip);
	await p.signIn(me);
	const r = await p.post('demo/start');
	return { status: r.status, data: r, state: async id => (await p.in(id, 'state')).body, phone: p };
}

test('sample data loads only in the test version', async () => {
	for (const APP_ENV of ['live', undefined, 'staging']) {
		const r = await visitor({ ...setup(), APP_ENV });
		assert.equal(r.status, 404, String(APP_ENV));
	}
	assert.equal((await visitor(testEnv())).status, 200);
});

test('the config says when sample data is available', async () => {
	const get = async APP_ENV => (await (await (await import('../src/worker.js')).default.fetch(new Request('https://example.com/api/config'), { ...setup(), APP_ENV })).json());
	assert.deepEqual(await get('test'), { test: true, demo: true });
	assert.deepEqual(await get('live'), { test: false, demo: false });
});

test('the samples cover every status and the visitor is in every group', async () => {
	const v = await visitor(testEnv()), states = [];
	for (const g of v.data.groups) states.push(await v.state(g.id));
	assert.deepEqual(states.map(s => [s.group.name, s.status]), [['Japan trip', 'active'], ['Beach house', 'ready'], ['Ski weekend', 'settled'], ['Old flat', 'archived'], ['Day out', 'active']]);
	assert.ok(states.every(s => s.me.name === 'Annie' && s.me.organiser));
	const japan = states[0];
	assert.deepEqual(japan.members.map(m => m.name).sort(), ['Annie', 'Anthony', 'Janet', 'John']);
	assert.equal(japan.done.length, 2, 'two people are done and two are still adding');
	assert.ok(!japan.done.includes(japan.me.id));
});

test('the samples cover currencies, uneven splits, left-out people and every category', async () => {
	const v = await visitor(testEnv()), japan = await v.state(v.data.groups[0].id);
	assert.deepEqual(japan.group.currencies, ['AUD', 'JPY', 'USD']);
	const x = japan.expenses;
	assert.deepEqual([...new Set(x.map(e => e.category))].sort(), ['Activities', 'Food', 'Other', 'Shopping', 'Stay', 'Transport']);
	assert.ok(x.some(e => e.currency === 'JPY' && e.bucket === 'JPY'), 'kept in yen');
	assert.ok(x.some(e => e.currency === 'JPY' && e.bucket === 'AUD' && e.rate > 0), 'converted from yen');
	assert.ok(x.some(e => e.currency === 'USD'), 'dollars');
	assert.ok(x.some(e => e.shares.length < japan.members.length), 'someone left out');
	assert.ok(x.some(e => new Set(e.shares.map(s => s.amount)).size > 1 && e.shares.length > 2), 'an uneven split');
	for (const e of x) assert.equal(e.shares.reduce((n, s) => n + s.amount, 0), e.bucketAmount, e.title);
});

test('some payments are made and some are still owing', async () => {
	const v = await visitor(testEnv());
	const beach = await v.state(v.data.groups[1].id), ski = await v.state(v.data.groups[2].id);
	assert.ok(beach.settled.length > 0 && beach.payments.length > 0);
	assert.ok(ski.settled.length > 0 && ski.payments.length === 0);
	for (const s of [beach, ski]) assert.deepEqual(Object.values(balances(s.expenses, s.settled)).flatMap(o => Object.values(o)).filter(Boolean).length === 0, s === ski);
});

test('every date and time is in the past', async () => {
	const v = await visitor(testEnv()), now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
	for (const g of v.data.groups) {
		const s = await v.state(g.id);
		for (const e of s.expenses) { assert.ok(e.date < today, `${e.title} ${e.date}`); assert.ok(e.at < now - DAY, e.title); }
		for (const p of s.settled) assert.ok(p.at < now, 'payment time');
	}
});

test('each visitor gets their own copy, under their own name', async () => {
	const env = testEnv();
	const a = await visitor(env, '1.1.1.1', 'Annie'), b = await visitor(env, '2.2.2.2', 'Kat');
	assert.notEqual(a.data.groups[0].id, b.data.groups[0].id);
	assert.equal((await b.state(b.data.groups[0].id)).me.name, 'Kat');
	assert.equal((await a.phone.in(b.data.groups[0].id, 'state')).status, 403, 'not each other\'s');
	const janet = await visitor(env, '3.3.3.3', 'Janet'), japan = await janet.state(janet.data.groups[0].id);
	assert.deepEqual(japan.members.map(m => m.name).sort(), ['Anthony', 'Janet', 'John', 'Sam'], 'a clash with a sample name makes room for another');
});

test('starting again replaces the visitor\'s own copy and nobody else\'s', async () => {
	const env = testEnv(), a = await visitor(env, '1.1.1.1', 'Annie'), b = await visitor(env, '2.2.2.2', 'Kat');
	const again = await a.phone.post('demo/start');
	assert.equal(again.groups.length, 5);
	assert.equal((await a.phone.get('me')).groups.length, 5);
	assert.equal((await b.phone.get('me')).groups.length, 5);
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM groups').first()).n, 10);
});

test('copies older than a week are removed when a new one is made', async () => {
	const env = testEnv(), old = await visitor(env);
	await env.DB.prepare('UPDATE groups SET demo_at = ?').bind(Date.now() - 8 * DAY).run();
	const count = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM groups').first()).n;
	assert.equal(await count(), 5);
	await visitor(env, '2.2.2.2', 'Kat');
	assert.equal(await count(), 5, 'the old five went, five new ones came');
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM expenses').first()).n, 19, 'their expenses went too');
	void old;
});

test('real groups are never removed', async () => {
	const env = testEnv(), jo = phone(env), { id } = await jo.create();
	await visitor(env);
	await env.DB.prepare('UPDATE groups SET demo_at = ? WHERE demo_at IS NOT NULL').bind(Date.now() - 30 * DAY).run();
	await visitor(env, '2.2.2.2', 'Kat');
	assert.equal((await jo.in(id, 'state')).group.name, 'Japan trip');
});
