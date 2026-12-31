import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_CODE, SITE, group, joined, phone, setup } from './phone.js';
import { startDemo } from '../src/demo.js';

async function sample(env) {
	const jo = phone(env);
	await jo.signIn('Jo');
	await jo.post('demo/start');
	return jo;
}

test('home lists each group with the status the group page shows', async () => {
	const env = { ...setup(), APP_ENV: 'test' }, jo = await sample(env);
	const home = await jo.get('home');
	assert.equal(home.person.name, 'Jo');
	assert.ok(home.groups.length >= 4);
	for (const g of home.groups) assert.equal(g.status, (await jo.in(g.id, 'state')).body.status, g.name);
	assert.deepEqual(new Set(home.groups.map(g => g.status)), new Set(['active', 'ready', 'settled', 'archived']));
	assert.deepEqual(Object.keys(home.groups[0]).sort(), ['emoji', 'id', 'name', 'status']);
	// Newest activity first
	const order = (await env.DB.prepare('SELECT name FROM groups ORDER BY active_at IS NULL, active_at DESC, name COLLATE NOCASE, id').all()).results.map(r => r.name);
	assert.deepEqual(home.groups.map(g => g.name), order);
	const times = (await env.DB.prepare('SELECT active_at AS t FROM groups').all()).results.map(r => r.t);
	assert.ok(new Set(times.filter(Boolean)).size > 1, 'sample groups have different activity times');
});

test('home shows someone only their own groups, and an admin every group', async () => {
	const env = { ...setup(), APP_ENV: 'test' }, jo = await sample(env);
	const amy = phone(env, '3.3.3.3');
	await amy.signIn('Amy');
	assert.deepEqual((await amy.get('home')).groups, []);
	const root = phone(env, '4.4.4.4');
	assert.equal((await root.signIn('Root', ADMIN_CODE)).person.name, 'Root');
	assert.equal((await root.get('home')).groups.length, (await jo.get('home')).groups.length);
});

test('home before a name is picked lists the names, and without sign-in is refused', async () => {
	const env = setup(), p = phone(env);
	assert.equal((await p.get('home')).status, 401);
	await p.signIn('Jo');
	assert.equal((await phone(env, '5.5.5.5').get('home')).status, 401);
});

const stored = async (env, id) => (await env.DB.prepare('SELECT status FROM groups WHERE id = ?').bind(id).first()).status;

test('the home page reads the stored status, which every change keeps right', async () => {
	const env = setup(), jo = phone(env);
	await jo.signIn('Jo');
	const { id } = await jo.create();
	const { me } = await jo.in(id, 'state');
	assert.equal(await stored(env, id), 'active');
	await jo.do(id, 'expenses/save', { key: 'home-key-1', title: 'Lunch', category: 'Food', date: '2026-12-01', paidBy: me.id, amount: 5000, split: { type: 'even', members: [me.id] } });
	await jo.do(id, 'status/done', { done: true });
	assert.equal(await stored(env, id), 'settled');
	assert.equal((await jo.get('home')).groups[0].status, 'settled');
	await jo.do(id, 'status/archive', { archived: true });
	assert.equal((await jo.get('home')).groups[0].status, 'archived');
});

test('a group with no stored status is worked out the first time home loads, and a wrong one is put right when the group opens', async () => {
	const env = { ...setup(), APP_ENV: 'test' }, jo = await sample(env);
	await env.DB.prepare('UPDATE groups SET status = NULL').run();
	const home = await jo.get('home');
	for (const g of home.groups) assert.equal(await stored(env, g.id), g.status, g.name);
	const g = home.groups.find(x => x.status === 'ready');
	await env.DB.prepare("UPDATE groups SET status = 'active' WHERE id = ?").bind(g.id).run();
	assert.equal((await jo.in(g.id, 'state')).body.status, 'ready');
	assert.equal(await stored(env, g.id), 'ready');
});

test('leaving a group updates its stored status', async () => {
	const { env, jo, id } = await group();
	const sam = await joined(env, id, 'Sam'), { me } = await jo.in(id, 'state');
	await jo.do(id, 'expenses/save', { key: 'leave-key-1', title: 'Lunch', category: 'Food', date: '2026-12-01', paidBy: me.id, amount: 5000, split: { type: 'even', members: [me.id] } });
	await jo.do(id, 'status/done', { done: true });
	assert.equal(await stored(env, id), 'active');
	assert.equal((await sam.post(`g/${id}/members/leave`, {})).status, 200);
	assert.equal(await stored(env, id), 'settled');
});
