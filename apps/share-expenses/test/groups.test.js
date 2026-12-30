import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined, phone, setup } from './phone.js';

test('creating a group makes its maker the organiser', async () => {
	const { jo, id } = await group();
	const r = await jo.in(id, 'state');
	assert.equal(r.group.name, 'Japan trip');
	assert.equal(r.group.currency, 'AUD');
	assert.equal(r.group.code, undefined, 'the code is no longer sent');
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

test('an organiser adds a member, who signs in under that name and is in the group', async () => {
	const { env, jo, id } = await group();
	await jo.do(id, 'members/add', { name: 'Sam' });
	const sam = phone(env, '2.2.2.2');
	await sam.signIn('sam');
	assert.equal((await sam.in(id, 'state')).me.name, 'Sam');
	assert.deepEqual((await sam.get('me')).groups.map(g => g.id), [id]);
	const kat = await joined(env, id, 'Kat');
	const state = await kat.in(id, 'state');
	assert.equal(state.me.organiser, false);
	assert.deepEqual(state.members.map(m => m.name), ['Jo', 'Kat', 'Sam']);
});

test('joining by code or link no longer exists, and a member cannot add themselves', async () => {
	const { env, jo, id } = await group();
	const kat = phone(env, '6.6.6.6');
	await kat.signIn('Kat');
	for (const body of [{ group: id }, { code: id }]) assert.equal((await kat.post('groups/join', body)).status, 404);
	assert.equal((await kat.do(id, 'members/add', { name: 'Kat' })).status, 403);
	assert.equal((await kat.in(id, 'state')).error, "You're not in this group");
	assert.deepEqual((await jo.in(id, 'state')).members.map(m => m.name), ['Jo']);
});

test('a group is only open to its own members', async () => {
	const { env, jo, id } = await group();
	assert.equal((await phone(env).in(id, 'state')).status, 401);
	const other = phone(env);
	const { id: otherId } = await other.create({ name: 'Flat', currency: 'AUD' }, 'Al');
	assert.equal((await other.in(id, 'state')).status, 403);
	assert.equal((await jo.in(otherId, 'state')).status, 403);
});

test('an organiser renames the group and changes its icon, but a member cannot', async () => {
	const { env, jo, id } = await group();
	assert.equal((await jo.do(id, 'group/save', { name: 'Okinawa trip', emoji: '🏖️' })).status, 200);
	const g = (await jo.in(id, 'state')).group;
	assert.equal(g.name, 'Okinawa trip');
	assert.equal(g.emoji, '🏖️');
	assert.equal((await jo.do(id, 'group/save', { name: '', emoji: '🏖️' })).status, 400);
	assert.equal((await jo.do(id, 'group/save', { name: 'Trip', emoji: 'x' })).status, 400);
	await jo.do(id, 'members/add', { name: 'Sam' });
	const sam = phone(env, '2.2.2.2');
	await sam.signIn('Sam');
	assert.equal((await sam.do(id, 'group/save', { name: 'Mine', emoji: '🏖️' })).status, 403);
	assert.equal((await jo.in(id, 'state')).group.name, 'Okinawa trip');
});
