import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';

const names = r => r.members.map(m => m.name + (m.organiser ? '*' : ''));

test('only organisers add, remove or promote members', async () => {
	const { env, id, code } = await group(), sam = await joined(env, code, 'Sam');
	for (const path of ['members/add', 'members/remove', 'members/organiser']) {
		assert.equal((await sam.do(id, path, { name: 'X', id: sam.gid })).status, 403, path);
	}
});

test('add, rename and remove a member', async () => {
	const { jo, id } = await group();
	let r = await jo.do(id, 'members/add', { name: ' Kat ' });
	assert.deepEqual(names(r), ['Jo*', 'Kat']);
	const kat = r.members.find(m => m.name === 'Kat').id;
	assert.equal((await jo.do(id, 'members/add', { name: 'kat' })).status, 409);
	assert.equal((await jo.do(id, 'members/rename', { id: kat, name: 'JO' })).status, 409);
	assert.deepEqual(names(await jo.do(id, 'members/rename', { id: kat, name: 'KAT' })), ['Jo*', 'KAT']);
	assert.deepEqual(names(await jo.do(id, 'members/remove', { id: kat })), ['Jo*']);
	assert.equal((await jo.do(id, 'members/remove', { id: kat })).status, 404);
	assert.deepEqual(names(await jo.do(id, 'members/add', { name: 'Kat' })), ['Jo*', 'Kat']);
});

test('members can rename themselves but not others', async () => {
	const { env, jo, id, code } = await group(), sam = await joined(env, code, 'Sam');
	const { me } = await sam.in(id, 'state');
	assert.equal((await sam.do(id, 'members/rename', { id: me.id, name: 'Samuel' })).me.name, 'Samuel');
	const joId = (await jo.in(id, 'state')).me.id;
	assert.equal((await sam.do(id, 'members/rename', { id: joId, name: 'Joanne' })).status, 403);
});

test('the group always keeps an organiser', async () => {
	const { env, jo, id, code } = await group(), sam = await joined(env, code, 'Sam');
	const joId = (await jo.in(id, 'state')).me.id, samId = (await sam.in(id, 'state')).me.id;
	assert.equal((await jo.do(id, 'members/organiser', { id: joId, organiser: false })).status, 409);
	assert.equal((await jo.do(id, 'members/remove', { id: joId })).status, 409);
	assert.deepEqual(names(await jo.do(id, 'members/organiser', { id: samId, organiser: true })), ['Jo*', 'Sam*']);
	assert.deepEqual(names(await jo.do(id, 'members/organiser', { id: joId, organiser: false })), ['Jo', 'Sam*']);
});

test('a removed member no longer has the group', async () => {
	const { env, jo, id, code } = await group(), sam = await joined(env, code, 'Sam');
	const samId = (await sam.in(id, 'state')).me.id;
	await jo.do(id, 'members/remove', { id: samId });
	assert.equal((await sam.in(id, 'state')).status, 403);
	assert.deepEqual((await sam.get('me')).groups, []);
});
