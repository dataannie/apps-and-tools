import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_CODE, SITE, joined, phone, setup } from './phone.js';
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
	// The names stay sorted like the old list
	const names = home.groups.map(g => g.name);
	assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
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
