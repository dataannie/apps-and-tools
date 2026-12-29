import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_CODE, group, joined, phone } from './phone.js';

const lunch = (paidBy, members) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 1000, split: { type: 'even', members } });

/* A group with Jo (organiser) and Sam, who paid for lunch, and an admin phone */
async function setup() {
	const g = await group(), sam = await joined(g.env, g.id, 'Sam');
	const state = await g.jo.in(g.id, 'state'), samId = state.members.find(m => m.name === 'Sam').id;
	await g.jo.do(g.id, 'expenses/save', lunch(samId, [state.me.id, samId]));
	const boss = phone(g.env, '4.4.4.4');
	await boss.signIn('Annie', ADMIN_CODE);
	return { ...g, sam, samId, boss };
}
const idOf = async (boss, name) => (await boss.get('people')).people.find(p => p.name === name).id;
const books = async (p, id) => { const { me, ...s } = await p.in(id, 'state'); return JSON.stringify({ e: s.expenses, p: s.payments, s: s.settled, m: s.members.map(m => m.name) }); };

test('only an admin sees or changes People', async () => {
	const { jo, boss } = await setup();
	for (const [m, path] of [['get', 'people'], ['post', 'people/delete'], ['post', 'people/organiser'], ['post', 'people/restore']]) assert.equal((await jo[m](path, {})).status, 403, path);
	const r = await boss.get('people');
	assert.deepEqual(r.people.map(p => p.name), ['Annie', 'Jo', 'Sam']);
	const sam = r.people.find(p => p.name === 'Sam');
	assert.deepEqual(sam.groups.map(g => [g.name, g.organiser]), [['Japan trip', false]]);
});

test('an admin makes someone an organiser, and a group keeps one', async () => {
	const { jo, boss, id } = await setup();
	const sam = await idOf(boss, 'Sam'), joId = await idOf(boss, 'Jo');
	await boss.post('people/organiser', { person: sam, group: id, organiser: true });
	assert.equal((await jo.in(id, 'state')).members.find(m => m.name === 'Sam').organiser, true);
	await boss.post('people/organiser', { person: joId, group: id, organiser: false });
	assert.equal((await boss.post('people/organiser', { person: sam, group: id, organiser: false })).status, 409, 'the last organiser stays');
	assert.equal((await boss.post('people/organiser', { person: await idOf(boss, 'Annie'), group: id, organiser: true })).status, 404, 'only people in the group');
});

test('deleting someone with expenses hides them and changes no balance or history', async () => {
	const { boss, jo, id, sam } = await setup();
	const before = await books(jo, id);
	const r = await boss.post('people/delete', { person: await idOf(boss, 'Sam') });
	assert.equal(r.status, 200);
	assert.equal(r.erased, false);
	assert.equal(await books(jo, id), before);
	assert.deepEqual(r.deleted.map(p => p.name), ['Sam']);
	assert.equal((await sam.get('me')).status, 401, 'they are signed out');
});

test('a hidden name cannot be picked, added or reused, and can be restored', async () => {
	const { env, boss, jo, id } = await setup();
	await boss.post('people/delete', { person: await idOf(boss, 'Sam') });
	const fresh = phone(env, '7.7.7.7');
	assert.equal((await fresh.signIn('Sam')).status, 409, 'the name is kept for them');
	assert.equal((await jo.do(id, 'members/add', { name: 'sam' })).status, 409);
	const back = await boss.post('people/restore', { person: (await boss.get('people')).deleted[0].id });
	assert.deepEqual(back.deleted, []);
	assert.equal((await phone(env, '8.8.8.8').signIn('Sam')).person.name, 'Sam');
});

test('someone in no group is erased for good and the name is free again', async () => {
	const { env, boss } = await setup();
	const r = await boss.post('people/delete', { person: await idOf(boss, 'Annie') });
	assert.equal(r.erased, true);
	assert.deepEqual(r.people.map(p => p.name), ['Jo', 'Sam']);
	assert.deepEqual(r.deleted, []);
	assert.equal((await phone(env, '8.8.8.8').signIn('Annie')).person.name, 'Annie', 'the name can be used again');
});

test('the only organiser of a group cannot be deleted', async () => {
	const { boss } = await setup();
	const r = await boss.post('people/delete', { person: await idOf(boss, 'Jo') });
	assert.equal(r.status, 409);
	assert.match(r.error, /only organiser of Japan trip/);
	assert.ok((await boss.get('people')).people.some(p => p.name === 'Jo'));
});

test('a member nothing refers to leaves the group list when they are deleted', async () => {
	const { boss, jo, id } = await setup();
	await jo.do(id, 'members/add', { name: 'Lee' });
	await boss.post('people/delete', { person: await idOf(boss, 'Lee') });
	assert.deepEqual((await jo.in(id, 'state')).members.map(m => m.name), ['Jo', 'Sam']);
});

test('after a person is hidden and their groups are gone, they can be erased', async () => {
	const { boss, jo, id } = await setup();
	await jo.do(id, 'members/add', { name: 'Lee' });
	const lee = await idOf(boss, 'Lee');
	await boss.post('people/delete', { person: lee });
	const r = await boss.post('people/delete', { person: lee });
	assert.equal(r.status, 200);
});

test('an organiser deletes an archived group, an admin restores it, and nothing is lost', async () => {
	const { env, jo, sam, boss, id } = await setup();
	assert.equal((await jo.do(id, 'status/delete')).status, 409, 'archive first');
	await jo.do(id, 'status/archive', { archived: true });
	const before = await books(jo, id);
	assert.equal((await sam.do(id, 'status/delete')).status, 403, 'organisers only');
	assert.equal((await jo.do(id, 'status/delete')).status, 200);
	for (const p of [jo, sam]) {
		assert.equal((await p.in(id, 'state')).status, 403);
		assert.deepEqual((await p.get('home')).groups, []);
	}
	assert.equal((await jo.do(id, 'status/restore')).status, 403, 'only an admin restores');
	const home = (await boss.get('home')).groups;
	assert.deepEqual(home.map(g => [g.name, g.status]), [['Japan trip', 'deleted']]);
	assert.equal((await boss.in(id, 'state')).body.status, 'deleted');
	assert.equal((await boss.do(id, 'expenses/save', {})).status, 409, 'nothing changes while it is deleted');
	assert.equal((await boss.do(id, 'status/restore')).status, 200);
	assert.equal((await jo.in(id, 'state')).body.status, 'archived');
	assert.equal(await books(jo, id), before);
	assert.equal((await phone(env, '9.9.9.9').get('home')).status, 401);
});

test('a deleted group is hidden from People counts as a group the person is in', async () => {
	const { boss, jo, id } = await setup();
	await jo.do(id, 'status/archive', { archived: true });
	await jo.do(id, 'status/delete');
	const sam = (await boss.get('people')).people.find(p => p.name === 'Sam');
	assert.deepEqual(sam.groups.map(g => g.gone), [true]);
});
