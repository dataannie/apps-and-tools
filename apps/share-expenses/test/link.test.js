import { test } from 'node:test';
import assert from 'node:assert/strict';
import { group, phone } from './phone.js';

test('someone who is signed in joins from the link under their own name', async () => {
	const { env, jo, id } = await group();
	const kat = phone(env, '6.6.6.6');
	await kat.signIn('Kat');
	assert.equal((await kat.join({ group: id })).id, id);
	assert.deepEqual((await jo.in(id, 'state')).members.map(m => m.name), ['Jo', 'Kat']);
	assert.equal((await phone(env, '5.5.5.5').join({ group: id })).status, 401, 'the app code comes first');
});

test('a link that does not match a group is refused, however often it is tried', async () => {
	const { env } = await group();
	const p = phone(env, '7.7.7.7');
	await p.signIn('Kim');
	for (let i = 0; i < 8; i++) assert.equal((await p.join({ group: `nope-${i}` })).status, 404);
	assert.equal((await p.join({ group: 5 })).status, 404);
	assert.equal((await p.join({ group: '' })).status, 404);
});

test('group ids are long and random', async () => {
	const { id } = await group(), other = await group();
	assert.match(id, /^[0-9a-f-]{36}$/);
	assert.notEqual(id, other.id);
});

test('an archived group cannot be joined from its link', async () => {
	const { env, jo, id } = await group();
	await jo.do(id, 'status/archive', { archived: true });
	const kat = phone(env, '8.8.8.8');
	await kat.signIn('Kat');
	assert.equal((await kat.join({ group: id })).status, 409);
});
