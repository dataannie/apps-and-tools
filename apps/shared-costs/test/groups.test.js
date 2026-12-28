import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined, phone, setup } from './phone.js';

test('creating a group makes its maker the organiser', async () => {
	const { jo, id, code } = await group();
	const r = await jo.in(id, 'state');
	assert.equal(r.group.name, 'Japan trip');
	assert.equal(r.group.currency, 'AUD');
	assert.match(code, /^[A-Z2-9]{6}$/);
	assert.deepEqual(r.me.name, 'Jo');
	assert.equal(r.me.organiser, true);
	assert.deepEqual(r.members.map(m => m.name), ['Jo']);
});

test('a group needs a name, a currency and your name', async () => {
	const p = phone(setup());
	assert.equal((await p.create({ name: '', currency: 'AUD', me: 'Jo' })).status, 400);
	assert.equal((await p.create({ name: 'Trip', currency: 'XXX', me: 'Jo' })).status, 400);
	assert.equal((await p.create({ name: 'Trip', currency: 'AUD', me: ' ' })).status, 400);
	assert.equal((await p.create({ name: 'x'.repeat(25), currency: 'AUD', me: 'Jo' })).status, 400);
});

test('a code shows the group and who is in it, in any case', async () => {
	const { env, code } = await group();
	const r = await phone(env).lookup(code.toLowerCase());
	assert.equal(r.group.name, 'Japan trip');
	assert.deepEqual(r.members.map(m => m.name), ['Jo']);
	assert.equal(r.group.code, undefined);
});

test('join by picking a name or adding one', async () => {
	const { env, jo, id, code } = await group();
	await jo.do(id, 'members/add', { name: 'Sam' });
	const p = phone(env, '2.2.2.2');
	const { members } = await p.lookup(code);
	const sam = members.find(m => m.name === 'Sam');
	const r = await p.join({ code, id: sam.id });
	assert.equal(r.id, id);
	assert.equal((await p.in(id, 'state')).me.name, 'Sam');
	const kat = await joined(env, code, 'Kat');
	const state = await kat.in(id, 'state');
	assert.equal(state.me.organiser, false);
	assert.deepEqual(state.members.map(m => m.name), ['Jo', 'Kat', 'Sam']);
	assert.equal((await phone(env).join({ code, name: 'kat' })).status, 409);
	assert.equal((await phone(env).join({ code, id: 'nobody' })).status, 404);
});

test('a group is only open to its own members', async () => {
	const { env, jo, id } = await group();
	assert.equal((await phone(env).in(id, 'state')).status, 401);
	const other = phone(env);
	const { id: otherId } = await other.create({ name: 'Flat', currency: 'AUD', me: 'Al' });
	assert.equal((await other.in(id, 'state')).status, 401);
	assert.equal((await jo.in(otherId, 'state')).status, 401);
});

test('wrong codes make people wait, and the wait grows', async () => {
	const { env, code } = await group(), p = phone(env, '9.9.9.9');
	for (let i = 0; i < 4; i++) assert.equal((await p.lookup('WRONG1')).status, 403);
	assert.equal((await p.lookup('WRONG1')).status, 403);
	const r = await p.lookup(code);
	assert.equal(r.status, 429);
	assert.match(r.error, /Wait 1 minute/);
	assert.equal((await phone(env, '8.8.8.8').lookup(code)).status, 200);
});

test('a right code clears the wrong ones before it', async () => {
	const { env, code } = await group(), p = phone(env, '7.7.7.7');
	for (let i = 0; i < 3; i++) await p.lookup('WRONG1');
	assert.equal((await p.lookup(code)).status, 200);
	for (let i = 0; i < 4; i++) assert.equal((await p.lookup('WRONG1')).status, 403);
});
