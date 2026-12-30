import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, phone } from './phone.js';
import { MIGRATIONS, migrate } from '../src/schema.js';
import { fakeD1 } from './d1.js';

const wait = () => new Promise(r => setTimeout(r, 4));
const spend = (paidBy, members, extra) => ({ title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy, amount: 3000, split: { type: 'even', members }, ...extra });
const order = async p => (await p.get('home')).groups.map(g => g.name);

/* Jo with three groups, made in order A, B, C, and a second person in A */
async function three() {
	const env = setup(), jo = phone(env), made = {};
	await jo.signIn('Jo');
	for (const name of ['A trip', 'B trip', 'C trip']) { made[name[0]] = (await jo.create({ name, currency: 'AUD', currencies: ['USD'] })).id; await wait(); }
	const ids = {};
	for (const k of 'ABC') { const s = await jo.in(made[k], 'state'); ids[k] = { id: made[k], jo: s.me.id }; }
	return { env, jo, g: ids };
}

test('a new group goes first, then each kind of activity brings its group to the top', async () => {
	const { jo, g } = await three();
	assert.deepEqual(await order(jo), ['C trip', 'B trip', 'A trip']);

	await jo.do(g.A.id, 'expenses/save', spend(g.A.jo, [g.A.jo]));
	assert.deepEqual(await order(jo), ['A trip', 'C trip', 'B trip'], 'adding an expense');
	await wait();

	const added = (await jo.do(g.B.id, 'expenses/save', spend(g.B.jo, [g.B.jo], { currency: 'USD' }))).expenses[0];
	assert.deepEqual(await order(jo), ['B trip', 'A trip', 'C trip']);
	await wait();
	await jo.do(g.C.id, 'expenses/save', spend(g.C.jo, [g.C.jo]));
	await wait();
	assert.equal((await order(jo))[0], 'C trip');

	await jo.do(g.B.id, 'expenses/save', { ...spend(g.B.jo, [g.B.jo], { currency: 'USD' }), id: added.id, title: 'Dinner' });
	assert.equal((await order(jo))[0], 'B trip', 'editing an expense');
	await wait();

	await jo.do(g.A.id, 'expenses/delete', { id: (await jo.in(g.A.id, 'state')).expenses[0].id });
	assert.equal((await order(jo))[0], 'A trip', 'deleting an expense');
});

test('the date typed on the expense does not change the order', async () => {
	const { jo, g } = await three();
	await jo.do(g.A.id, 'expenses/save', spend(g.A.jo, [g.A.jo], { date: '2020-01-01' }));
	assert.equal((await order(jo))[0], 'A trip');
});

test('marking a payment, converting, and undoing both count as activity', async () => {
	const env = setup(), jo = phone(env);
	await jo.signIn('Jo');
	const mk = async name => (await jo.create({ name, currency: 'AUD', currencies: ['USD'] })).id;
	const a = await mk('A trip'), b = await mk('B trip');
	const boss = phone(env, '3.3.3.3');
	await boss.signIn('Annie', 'smash-kitchen');
	await boss.do(a, 'members/add', { name: 'Sam' });
	const sam = phone(env, '2.2.2.2');
	await sam.signIn('Sam');
	const { me: joA, members } = await jo.in(a, 'state'), samId = members.find(m => m.name === 'Sam').id;
	await jo.do(a, 'expenses/save', spend(joA.id, [joA.id, samId], { currency: 'USD' }));
	await wait();
	await jo.do(b, 'expenses/save', spend((await jo.in(b, 'state')).me.id, [(await jo.in(b, 'state')).me.id]));
	assert.equal((await order(jo))[0], 'B trip');
	await wait();
	const conv = await jo.do(a, 'conversions/save', { currency: 'AUD', rates: { USD: 1.5 } });
	assert.equal((await order(jo))[0], 'A trip', 'converting');
	await wait();
	await jo.do(b, 'expenses/save', spend((await jo.in(b, 'state')).me.id, [(await jo.in(b, 'state')).me.id]));
	assert.equal((await order(jo))[0], 'B trip');
	await wait();
	await jo.do(a, 'conversions/undo', { id: conv.conversions[0].id });
	assert.equal((await order(jo))[0], 'A trip', 'undoing a conversion');
	await wait();
	const pay = (await jo.in(a, 'state')).payments[0];
	await jo.do(b, 'expenses/save', spend((await jo.in(b, 'state')).me.id, [(await jo.in(b, 'state')).me.id]));
	await wait();
	const paid = await sam.do(a, 'payments/settle', { from: pay.from, to: pay.to, currency: pay.currency, amount: pay.amount });
	assert.equal((await order(jo))[0], 'A trip', 'marking a payment');
	await wait();
	await jo.do(b, 'expenses/save', spend((await jo.in(b, 'state')).me.id, [(await jo.in(b, 'state')).me.id]));
	await wait();
	await sam.do(a, 'payments/undo', { id: paid.settled[0].id });
	assert.equal((await order(jo))[0], 'A trip', 'undoing a payment');
});

test('a change that fails does not move the group', async () => {
	const { jo, g } = await three();
	assert.equal((await jo.do(g.A.id, 'expenses/save', spend(g.A.jo, [g.A.jo], { title: '' }))).status, 400);
	assert.deepEqual(await order(jo), ['C trip', 'B trip', 'A trip']);
});

test('the front page is still one trip', async () => {
	const { env, jo, g } = await three();
	await jo.do(g.A.id, 'expenses/save', spend(g.A.jo, [g.A.jo]));
	let trips = 0;
	const db = env.DB, batch = db.batch.bind(db), prepare = db.prepare.bind(db);
	db.batch = l => (trips++, batch(l));
	db.prepare = sql => ({ ...prepare(sql), first: () => (trips++, prepare(sql).first()), all: () => (trips++, prepare(sql).all()), run: () => (trips++, prepare(sql).run()), bind: (...a) => ({ ...prepare(sql).bind(...a), first: () => (trips++, prepare(sql).bind(...a).first()), all: () => (trips++, prepare(sql).bind(...a).all()), run: () => (trips++, prepare(sql).bind(...a).run()) }) });
	const before = trips;
	await jo.get('home');
	// Signing in checks the token once; the page itself is one batch
	assert.ok(trips - before <= 3, `trips ${trips - before}`);
});

test('groups with no date go last, in name order', async () => {
	const env = setup(), jo = phone(env);
	await jo.signIn('Jo');
	const made = [];
	for (const n of ['Zed', 'Amy', 'Mid']) made.push((await jo.create({ name: n, currency: 'AUD', currencies: [] })).id);
	for (const id of made) await env.DB.prepare('UPDATE groups SET active_at = NULL WHERE id = ?').bind(id).run();
	await env.DB.prepare('UPDATE groups SET active_at = 5 WHERE id = ?').bind(made[0]).run();
	assert.deepEqual(await order(jo), ['Zed', 'Amy', 'Mid']);
});

test('two visits at the same moment can both bring an old database up to date', async () => {
	const db = fakeD1();
	await migrate(db, MIGRATIONS.slice(0, -1));
	await db.prepare("INSERT INTO groups (id, name, code, currency) VALUES ('g1', 'A', 'ABCDEF', 'AUD')").run();
	const results = await Promise.all([migrate(db), migrate(db), migrate(db)]);
	assert.deepEqual(results, [MIGRATIONS.length, MIGRATIONS.length, MIGRATIONS.length]);
	assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('groups') WHERE name = 'active_at'").first()).n, 1);
});
