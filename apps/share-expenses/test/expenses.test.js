import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';

const lunch = (paidBy, members, extra = {}) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 1000, split: { type: 'even', members }, ...extra });

async function trip() {
	const g = await group(), sam = await joined(g.env, g.code, 'Sam');
	const { me: jo, members } = await g.jo.in(g.id, 'state');
	return { ...g, sam, joId: jo.id, samId: members.find(m => m.name === 'Sam').id };
}

test('an expense is split between the people ticked', async () => {
	const { jo, id, joId, samId } = await trip();
	const r = await jo.do(id, 'expenses/save', lunch(joId, [joId, samId]));
	assert.equal(r.expenses.length, 1);
	const [e] = r.expenses;
	assert.deepEqual([e.title, e.category, e.date, e.amount, e.currency, e.paidBy], ['Lunch', 'Food', '2027-01-02', 1000, 'AUD', joId]);
	assert.deepEqual(e.shares, [{ member: joId, amount: 500 }, { member: samId, amount: 500 }]);
});

test('uneven bills use exact amounts', async () => {
	const { jo, id, joId, samId } = await trip();
	const r = await jo.do(id, 'expenses/save', lunch(samId, [], { split: { type: 'exact', shares: { [joId]: 700, [samId]: 300 } } }));
	assert.deepEqual(r.expenses[0].shares, [{ member: joId, amount: 700 }, { member: samId, amount: 300 }]);
	assert.equal(r.expenses[0].paidBy, samId);
});

test('an expense needs sensible details', async () => {
	const { jo, id, joId } = await trip(), ok = lunch(joId, [joId]);
	for (const bad of [{ title: ' ' }, { title: 'x'.repeat(41) }, { category: 'Fun' }, { date: '2027-02-30' }, { date: 'soon' }, { amount: 0 }, { amount: 10.5 }, { paidBy: 'nobody' }]) {
		assert.equal((await jo.do(id, 'expenses/save', { ...ok, ...bad })).status, 400, JSON.stringify(bad));
	}
});

test('expenses are listed newest first', async () => {
	const { jo, id, joId } = await trip();
	for (const date of ['2027-01-02', '2027-01-05', '2027-01-03']) await jo.do(id, 'expenses/save', lunch(joId, [joId], { date }));
	assert.deepEqual((await jo.in(id, 'state')).expenses.map(e => e.date), ['2027-01-05', '2027-01-03', '2027-01-02']);
});

test('whoever added an expense, or an organiser, can change or delete it', async () => {
	const { jo, sam, id, joId, samId } = await trip();
	const mine = (await sam.do(id, 'expenses/save', lunch(samId, [samId]))).expenses[0].id;
	const joes = (await jo.do(id, 'expenses/save', lunch(joId, [joId]))).expenses.find(e => e.createdBy === joId).id;
	assert.equal((await sam.do(id, 'expenses/save', { ...lunch(samId, [samId]), id: joes })).status, 403);
	assert.equal((await sam.do(id, 'expenses/delete', { id: joes })).status, 403);
	assert.equal((await sam.do(id, 'expenses/save', { ...lunch(samId, [samId]), id: mine, title: 'Dinner' })).expenses.find(e => e.id === mine).title, 'Dinner');
	const edited = await jo.do(id, 'expenses/save', { ...lunch(joId, [joId, samId]), id: mine, amount: 2000 });
	assert.deepEqual(edited.expenses.find(e => e.id === mine).shares.map(s => s.amount), [1000, 1000]);
	assert.equal((await jo.do(id, 'expenses/delete', { id: mine })).expenses.length, 1);
	assert.equal((await sam.do(id, 'expenses/delete', { id: mine })).status, 404);
	assert.equal((await sam.do(id, 'expenses/delete', { id: joes })).status, 403);
	assert.equal((await sam.do(id, 'expenses/delete', { id: samId })).status, 404);
});

test('an expense belongs to its group', async () => {
	const { jo, id, joId } = await trip();
	const other = await group();
	const eid = (await jo.do(id, 'expenses/save', lunch(joId, [joId]))).expenses[0].id;
	assert.equal((await other.jo.do(other.id, 'expenses/delete', { id: eid })).status, 404);
});

test('someone with expenses cannot be removed from the group', async () => {
	const { jo, sam, id, joId, samId } = await trip();
	await sam.do(id, 'expenses/save', lunch(samId, [joId]));
	assert.equal((await jo.do(id, 'members/remove', { id: samId })).status, 409);
	assert.equal((await jo.do(id, 'members/remove', { id: joId })).status, 409);
	await sam.do(id, 'expenses/delete', { id: (await jo.in(id, 'state')).expenses[0].id });
	assert.equal((await jo.do(id, 'members/remove', { id: samId })).status, 200);
});

test('sending the same new expense twice records it once', async () => {
	const { jo, id, joId, samId } = await trip();
	const body = lunch(joId, [joId, samId], { key: 'a1b2c3d4-e5f6' });
	await jo.do(id, 'expenses/save', body);
	const r = await jo.do(id, 'expenses/save', body);
	assert.equal(r.expenses.length, 1);
	assert.equal(r.expenses[0].id, 'a1b2c3d4-e5f6');
});

test('a key already used in another group is refused', async () => {
	const a = await trip();
	await a.jo.do(a.id, 'expenses/save', lunch(a.joId, [a.joId, a.samId], { key: 'shared-key-0001' }));
	const other = await a.jo.create({ name: 'Ski', currency: 'AUD', currencies: [], me: 'Jo' });
	const { me } = await a.jo.in(other.id, 'state');
	const r = await a.jo.do(other.id, 'expenses/save', lunch(me.id, [me.id], { key: 'shared-key-0001' }));
	assert.equal(r.status, 409);
});
