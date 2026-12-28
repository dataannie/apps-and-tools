import test from 'node:test';
import assert from 'node:assert/strict';
import { group, joined } from './phone.js';
import { fakeR2 } from './r2.js';

const jpeg = (n = 100) => Uint8Array.from({ length: n }, (_, i) => (i < 3 ? [0xff, 0xd8, 0xff][i] : i % 251));
const lunch = (paidBy, members) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 1000, split: { type: 'even', members } });

async function trip() {
	const g = await group();
	g.env.RECEIPTS = fakeR2();
	const sam = await joined(g.env, g.code, 'Sam');
	const { me, members } = await g.jo.in(g.id, 'state');
	const samId = members.find(m => m.name === 'Sam').id;
	const e = (await g.jo.do(g.id, 'expenses/save', lunch(me.id, [me.id, samId]))).expenses[0];
	return { ...g, sam, joId: me.id, samId, e };
}
const put = (p, id, eid, bytes) => p.bin('PUT', `g/${id}/expenses/receipt?e=${eid}`, bytes, { 'Content-Type': 'image/jpeg' });

test('the app says whether receipts are set up', async () => {
	const g = await group();
	assert.equal((await g.jo.get('config')).receipts, false);
	g.env.RECEIPTS = fakeR2();
	assert.equal((await g.jo.get('config')).receipts, true);
});

test('a receipt can be added, viewed and removed', async () => {
	const { jo, sam, id, e, env } = await trip();
	assert.equal(e.receipt, 0);
	assert.equal((await put(jo, id, e.id, jpeg())).status, 200);
	assert.equal((await jo.in(id, 'state')).expenses[0].receipt, 1);
	const seen = await sam.bin('GET', `g/${id}/expenses/receipt?e=${e.id}`);
	assert.equal(seen.status, 200);
	assert.equal(seen.headers.get('Content-Type'), 'image/jpeg');
	assert.equal((await seen.arrayBuffer()).byteLength, 100);
	assert.equal((await jo.bin('DELETE', `g/${id}/expenses/receipt?e=${e.id}`)).status, 200);
	assert.equal((await jo.in(id, 'state')).expenses[0].receipt, 0);
	assert.equal(env.RECEIPTS.files.size, 0);
});

test('a new photo replaces the old one', async () => {
	const { jo, id, e, env } = await trip();
	await put(jo, id, e.id, jpeg(100));
	await put(jo, id, e.id, jpeg(200));
	assert.equal(env.RECEIPTS.files.size, 1);
	const r = await jo.bin('GET', `g/${id}/expenses/receipt?e=${e.id}`);
	assert.equal((await r.arrayBuffer()).byteLength, 200);
});

test('only people in the group can open a receipt', async () => {
	const { jo, id, e } = await trip();
	await put(jo, id, e.id, jpeg());
	const other = await group();
	assert.equal((await other.jo.bin('GET', `g/${id}/expenses/receipt?e=${e.id}`)).status, 401);
});

test('a receipt from another group is not reachable through this one', async () => {
	const a = await trip();
	await put(a.jo, a.id, a.e.id, jpeg());
	const other = await a.jo.create({ name: 'Ski', currency: 'AUD', currencies: [], me: 'Jo' });
	assert.equal((await a.jo.bin('GET', `g/${other.id}/expenses/receipt?e=${a.e.id}`)).status, 404);
});

test('only whoever added the expense, or an organiser, can change its receipt', async () => {
	const { sam, id, e, jo, samId } = await trip();
	assert.equal((await put(sam, id, e.id, jpeg())).status, 403);
	assert.equal((await sam.bin('DELETE', `g/${id}/expenses/receipt?e=${e.id}`)).status, 403);
	// the organiser can change one on Sam's expense
	const s = (await sam.do(id, 'expenses/save', lunch(samId, [samId]))).expenses.find(x => x.createdBy === samId);
	assert.equal((await put(jo, id, s.id, jpeg())).status, 200);
});

test('only photos of a sensible size are kept', async () => {
	const { jo, id, e, env } = await trip();
	assert.equal((await put(jo, id, e.id, new TextEncoder().encode('not a photo at all, just text'))).status, 400);
	assert.equal((await put(jo, id, e.id, jpeg(1_500_001))).status, 413);
	assert.equal((await put(jo, id, 'nope', jpeg())).status, 404);
	assert.equal(env.RECEIPTS.files.size, 0);
});

test('deleting an expense deletes its receipt', async () => {
	const { jo, id, e, env } = await trip();
	await put(jo, id, e.id, jpeg());
	assert.equal(env.RECEIPTS.files.size, 1);
	await jo.do(id, 'expenses/delete', { id: e.id });
	assert.equal(env.RECEIPTS.files.size, 0);
});

test('without storage the receipt routes say so and expenses still work', async () => {
	const g = await group();
	const { me, members } = await g.jo.in(g.id, 'state');
	const e = (await g.jo.do(g.id, 'expenses/save', lunch(me.id, [me.id]))).expenses[0];
	assert.equal((await put(g.jo, g.id, e.id, jpeg())).status, 503);
	assert.equal((await g.jo.do(g.id, 'expenses/delete', { id: e.id })).status, 200);
});
