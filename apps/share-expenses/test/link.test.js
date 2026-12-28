import { test } from 'node:test';
import assert from 'node:assert/strict';
import { group, phone } from './phone.js';

test('a group id looks up the group and its members without a code', async () => {
	const { env, id } = await group();
	const r = await phone(env, '5.5.5.5').post('groups/lookup', { group: id });
	assert.equal(r.group.id, id);
	assert.equal(r.group.name, 'Japan trip');
	assert.deepEqual(r.members.map(m => m.name), ['Jo']);
});

test('someone can join from the link by picking a name or adding one', async () => {
	const { env, jo, id } = await group();
	const jo2 = phone(env, '5.5.5.5');
	const listed = (await jo2.post('groups/lookup', { group: id })).members[0];
	const same = await jo2.join({ group: id, id: listed.id });
	assert.equal(same.id, id);
	assert.equal((await jo2.in(id, 'state')).me.name, 'Jo');
	const kat = phone(env, '6.6.6.6');
	await kat.join({ group: id, name: 'Kat' });
	assert.deepEqual((await jo.in(id, 'state')).members.map(m => m.name), ['Jo', 'Kat']);
});

test('a link that does not match a group is refused, however often it is tried', async () => {
	const { env } = await group();
	const p = phone(env, '7.7.7.7');
	for (let i = 0; i < 8; i++) assert.equal((await p.post('groups/lookup', { group: `nope-${i}` })).status, 404);
	assert.equal((await p.post('groups/lookup', { group: 5 })).status, 404);
	assert.equal((await p.post('groups/lookup', { group: '' })).status, 404);
});

test('group ids are long and random', async () => {
	const { id } = await group(), other = await group();
	assert.match(id, /^[0-9a-f-]{36}$/);
	assert.notEqual(id, other.id);
});

test('an archived group cannot be joined from its link', async () => {
	const { env, jo, id } = await group();
	await jo.do(id, 'status/archive', { archived: true });
	assert.equal((await phone(env, '8.8.8.8').join({ group: id, name: 'Kat' })).status, 409);
});
