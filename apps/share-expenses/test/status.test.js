import { test } from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';
import { statusOf } from '../src/status.js';

const spend = (paidBy, members, amount = 3000) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount, split: { type: 'even', members } });

/* Jo and Sam, with one expense that Jo paid for both */
async function pair() {
	const g = await group(), sam = await joined(g.env, g.code, 'Sam');
	const state = await g.jo.in(g.id, 'state');
	const [joId, samId] = [state.me.id, state.members.find(m => m.name === 'Sam').id];
	await g.jo.do(g.id, 'expenses/save', spend(joId, [joId, samId]));
	return { ...g, sam, joId, samId };
}

test('the status is worked out from done marks, expenses and payments', () => {
	const m = done => ({ done });
	const base = { archived: false, expenses: [{}], members: [m(1), m(1)], payments: [{}] };
	assert.equal(statusOf(base), 'ready');
	assert.equal(statusOf({ ...base, payments: [] }), 'settled');
	assert.equal(statusOf({ ...base, members: [m(1), m(0)] }), 'active');
	assert.equal(statusOf({ ...base, expenses: [] }), 'active');
	assert.equal(statusOf({ ...base, archived: true }), 'archived');
});

test('a new group is active and a group of one can mark itself done', async () => {
	const { jo, id } = await group();
	assert.equal((await jo.in(id, 'state')).body.status, 'active');
	const r = await jo.do(id, 'status/done', { done: true });
	assert.equal(r.body.status, 'active', 'no expenses yet');
	assert.deepEqual(r.done, [r.me.id]);
});

test('everyone marking done makes the group ready, and undoing goes back', async () => {
	const { jo, sam, id, joId, samId } = await pair();
	assert.equal((await jo.do(id, 'status/done', { done: true })).body.status, 'active');
	const ready = await sam.do(id, 'status/done', { done: true });
	assert.equal(ready.body.status, 'ready');
	assert.deepEqual(ready.done.sort(), [joId, samId].sort());
	assert.equal((await sam.do(id, 'status/done', { done: false })).body.status, 'active');
});

test('changing an expense clears only the done mark of the person who changed it', async () => {
	const { jo, sam, id, joId, samId } = await pair();
	await jo.do(id, 'status/done', { done: true });
	assert.equal((await sam.do(id, 'status/done', { done: true })).body.status, 'ready');
	const eid = (await jo.in(id, 'state')).expenses[0].id;
	let r = await jo.do(id, 'expenses/save', { ...spend(joId, [joId, samId], 4000), id: eid });
	assert.deepEqual([r.body.status, r.done], ['active', [samId]]);
	assert.equal((await jo.do(id, 'status/done', { done: true })).body.status, 'ready');
	r = await jo.do(id, 'expenses/delete', { id: eid });
	assert.deepEqual([r.body.status, r.done], ['active', [samId]]);
});

test('adding an expense clears only the done mark of the person who added it', async () => {
	const { jo, sam, id, joId, samId } = await pair();
	await jo.do(id, 'status/done', { done: true });
	await sam.do(id, 'status/done', { done: true });
	const r = await sam.do(id, 'expenses/save', spend(joId, [joId, samId], 1000));
	assert.deepEqual([r.body.status, r.done], ['active', [joId]], 'Sam added it, even though Jo paid');
});

test('paying everything makes the group settled, and undoing a payment makes it ready again', async () => {
	const { jo, sam, id } = await pair();
	await jo.do(id, 'status/done', { done: true });
	const ready = await sam.do(id, 'status/done', { done: true });
	const settled = await sam.do(id, 'payments/settle', ready.payments[0]);
	assert.equal(settled.body.status, 'settled');
	assert.equal((await sam.do(id, 'payments/undo', { id: settled.settled[0].id })).body.status, 'ready');
});

test('a new member makes a ready group active again', async () => {
	const { env, jo, sam, id, code } = await pair();
	await jo.do(id, 'status/done', { done: true });
	await sam.do(id, 'status/done', { done: true });
	await joined(env, code, 'Kat');
	assert.equal((await jo.in(id, 'state')).body.status, 'active');
});

test('only an organiser archives, and an archived group is read-only', async () => {
	const { jo, sam, id, joId, samId } = await pair();
	assert.equal((await sam.do(id, 'status/archive', { archived: true })).status, 403);
	assert.equal((await jo.do(id, 'status/archive', { archived: true })).body.status, 'archived');
	for (const [path, body] of [['expenses/save', spend(joId, [joId])], ['members/add', { name: 'Kat' }], ['status/done', { done: true }], ['currencies/save', { currencies: [] }]]) {
		assert.equal((await jo.do(id, path, body)).status, 409, path);
	}
	assert.equal((await sam.do(id, 'members/rename', { id: samId, name: 'Samuel' })).status, 200, 'people can still rename themselves');
	assert.equal((await jo.in(id, 'state')).body.status, 'archived');
	assert.equal((await jo.do(id, 'status/archive', { archived: false })).body.status, 'active');
});

test('an organiser marks everyone done, and a member cannot', async () => {
	const { jo, sam, id, joId, samId } = await pair();
	const denied = await sam.do(id, 'status/done-all', {});
	assert.ok(denied.status >= 400, 'only an organiser can');
	const r = await jo.do(id, 'status/done-all', {});
	assert.deepEqual(r.done.sort(), [joId, samId].sort());
	assert.equal(r.body.status, 'ready', 'the stored status follows');
	assert.equal((await sam.do(id, 'status/done', { done: false })).body.status, 'active', 'a member can still undo their own mark');
});
