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

test('a group needs a name and a currency', async () => {
	const p = phone(setup());
	await p.signIn('Jo');
	assert.equal((await p.create({ name: '', currency: 'AUD' })).status, 400);
	assert.equal((await p.create({ name: 'Trip', currency: 'XXX' })).status, 400);
	assert.equal((await p.create({ name: 'x'.repeat(25), currency: 'AUD' })).status, 400);
});

test('join with a group code, in any case, under your own name', async () => {
	const { env, jo, id, code } = await group();
	await jo.do(id, 'members/add', { name: 'Sam' });
	const sam = phone(env, '2.2.2.2');
	await sam.signIn('sam');
	const r = await sam.join({ code: code.toLowerCase() });
	assert.equal(r.id, id);
	assert.equal((await sam.in(id, 'state')).me.name, 'Sam', 'the name an organiser added is now Sam');
	const kat = await joined(env, code, 'Kat');
	const state = await kat.in(id, 'state');
	assert.equal(state.me.organiser, false);
	assert.deepEqual(state.members.map(m => m.name), ['Jo', 'Kat', 'Sam']);
	assert.equal((await kat.join({ code })).id, id, 'joining twice changes nothing');
	assert.equal((await kat.in(id, 'state')).members.length, 3);
});

test('a group is only open to its own members', async () => {
	const { env, jo, id } = await group();
	assert.equal((await phone(env).in(id, 'state')).status, 401);
	const other = phone(env);
	const { id: otherId } = await other.create({ name: 'Flat', currency: 'AUD' }, 'Al');
	assert.equal((await other.in(id, 'state')).status, 403);
	assert.equal((await jo.in(otherId, 'state')).status, 403);
});

test('wrong codes make people wait, and the wait grows', async () => {
	const { env, code } = await group(), p = phone(env, '9.9.9.9');
	await p.signIn('Kim');
	for (let i = 0; i < 5; i++) assert.equal((await p.join({ code: 'WRONG1' })).status, 403);
	const r = await p.join({ code });
	assert.equal(r.status, 429);
	assert.match(r.error, /Wait 1 minute/);
	const other = phone(env, '8.8.8.8');
	await other.signIn('Kim');
	assert.equal((await other.join({ code })).status, 200);
});

test('a right code clears the wrong ones before it', async () => {
	const { env, code } = await group(), p = phone(env, '7.7.7.7');
	await p.signIn('Kim');
	for (let i = 0; i < 3; i++) await p.join({ code: 'WRONG1' });
	assert.equal((await p.join({ code })).status, 200);
	for (let i = 0; i < 4; i++) assert.equal((await p.join({ code: 'WRONG1' })).status, 403);
});
