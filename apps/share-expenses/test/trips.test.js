import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';
import { APP_CODE, ADMIN_CODE, SITE, phone, setup } from './phone.js';

/* A database that counts trips: each read, write or batch is one, however many statements ride in it */
function counted() {
	const real = fakeD1(), box = { trips: 0 };
	const wrap = (s) => ({
		bind: (...a) => wrap(s.bind(...a)),
		first: () => (box.trips++, s.first()),
		all: () => (box.trips++, s.all()),
		run: () => (box.trips++, s.run()),
		exec: () => s.exec(),
	});
	box.db = { prepare: sql => wrap(real.prepare(sql)), batch: list => (box.trips++, real.batch(list)) };
	return box;
}

async function setUp() {
	const box = counted(), env = { DB: box.db, APP_ENV: 'live', APP_CODE, ADMIN_CODE };
	const jo = phone(env);
	const { id } = await jo.create();
	const { me } = await jo.in(id, 'state');
	return { box, env, jo, id, me };
}
const trips = async (box, run) => { const before = box.trips; await run(); return box.trips - before; };

test('opening a group takes one trip to the database', async () => {
	const { box, jo, id } = await setUp();
	assert.equal(await trips(box, () => jo.in(id, 'state')), 1);
});

test('saving an expense takes four trips, and clears the done marks with it', async () => {
	const { box, jo, id, me } = await setUp();
	await jo.do(id, 'status/done', { done: true });
	let state;
	const n = await trips(box, async () => { state = await jo.do(id, 'expenses/save', { key: 'trip-key-1', title: 'Lunch', category: 'Food', date: '2026-12-01', paidBy: me.id, amount: 5000, split: { type: 'even', members: [me.id] } }); });
	assert.equal(n, 4);
	assert.deepEqual(state.done, []);
	assert.equal(state.expenses.length, 1);
});

test('a change shows the person\'s own new name straight away', async () => {
	const { jo, id, me } = await setUp();
	const r = await jo.do(id, 'members/rename', { id: me.id, name: 'Josephine' });
	assert.equal(r.me.name, 'Josephine');
	assert.equal(r.members[0].name, 'Josephine');
});

test('the config needs no database, and an up-to-date database is checked in one trip', async () => {
	const box = counted(), env = { DB: box.db, APP_ENV: 'live', APP_CODE, ADMIN_CODE };
	const res = await worker.fetch(new Request(`${SITE}/api/config`), env);
	assert.equal(res.status, 200);
	assert.equal(box.trips, 0);
	await worker.fetch(new Request(`${SITE}/api/me`), env);
	const first = box.trips;
	// A second Worker starting on the same, now up-to-date database
	const again = { ...env, DB: { prepare: box.db.prepare, batch: box.db.batch } };
	const before = box.trips;
	await worker.fetch(new Request(`${SITE}/api/me`), again);
	// One trip to check the tables, one to look up the sign-in that isn't there
	assert.equal(box.trips - before, 2);
	assert.ok(first > 1);
});

test('the home page takes two trips, however many groups there are', async () => {
	const box = counted(), env = { DB: box.db, APP_ENV: 'test', APP_CODE, ADMIN_CODE };
	const jo = phone(env);
	await jo.signIn('Jo');
	await jo.post('demo/start');
	assert.ok((await jo.get('home')).groups.length >= 4);
	assert.equal(await trips(box, () => jo.get('home')), 2);
});

test('entering the app code takes two trips and brings the names to pick from, and picking a name takes four and brings the home page', async () => {
	const box = counted(), env = { DB: box.db, APP_ENV: 'live', APP_CODE, ADMIN_CODE };
	const first = phone(env);
	await first.signIn('Sam');
	const call = (path, body, token) => worker.fetch(new Request(`${SITE}/api/${path}`, { method: 'POST', headers: { Origin: SITE, 'CF-Connecting-IP': '9.9.9.9', 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }), env);
	let r;
	const code = await trips(box, async () => { r = await (await call('app/code', { code: APP_CODE })).json(); });
	assert.equal(code, 2);
	assert.deepEqual(r.people.map(p => p.name), ['Sam']);
	const sam = r.people[0].id;
	assert.equal(await trips(box, async () => { r = await (await call('app/name', { id: sam }, r.token)).json(); }), 4);
	assert.equal(r.person.name, 'Sam');
	assert.deepEqual(r.groups, []);
});

test('a new name is refused if it is taken in any letter case, and a wrong code still starts the wait', async () => {
	const env = setup(), jo = phone(env);
	await jo.signIn('Jo');
	const call = async (path, body, token) => worker.fetch(new Request(`${SITE}/api/${path}`, { method: 'POST', headers: { Origin: SITE, 'CF-Connecting-IP': '8.8.8.8', 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }), env);
	const { token } = await (await call('app/code', { code: APP_CODE })).json();
	assert.equal((await call('app/name', { name: 'JO' }, token)).status, 409);
	assert.equal((await call('app/name', { name: 'Jos' }, token)).status, 200);
	const bad = phone(env, '7.7.7.7');
	for (let i = 0; i < 5; i++) assert.equal((await bad.post('app/code', { code: 'nope-nope' })).status, 403);
	assert.equal((await bad.post('app/code', { code: APP_CODE })).status, 429);
});

test('an archived group still refuses changes, and a change needs no separate look at the group', async () => {
	const { box, jo, id } = await setUp();
	await jo.do(id, 'status/archive', { archived: true });
	assert.equal((await jo.do(id, 'status/done', { done: true })).error, 'This group is archived. Unarchive it to change it.');
	await jo.do(id, 'status/archive', { archived: false });
	// Sign-in and archived check, the change, and the group reply
	assert.equal(await trips(box, () => jo.do(id, 'status/done', { done: true })), 3);
});

test('adding a member looks the name up once', async () => {
	const { box, jo, id } = await setUp();
	assert.equal(await trips(box, () => jo.do(id, 'members/add', { name: 'Sam' })), 4);
});

test('editing and deleting an expense, and removing a member, take four trips each', async () => {
	const { box, jo, id, me } = await setUp();
	const body = { key: 'trip-key-9', title: 'Lunch', category: 'Food', date: '2026-12-01', paidBy: me.id, amount: 5000, split: { type: 'even', members: [me.id] } };
	const saved = await jo.do(id, 'expenses/save', body);
	const eid = saved.expenses[0].id;
	assert.equal(await trips(box, () => jo.do(id, 'expenses/save', { ...body, key: undefined, id: eid, title: 'Dinner' })), 4);
	assert.equal(await trips(box, () => jo.do(id, 'expenses/delete', { id: eid })), 4);
	await jo.do(id, 'members/add', { name: 'Sam' });
	const sam = (await jo.in(id, 'state')).members.find(m => m.name === 'Sam');
	assert.equal(await trips(box, () => jo.do(id, 'members/remove', { id: sam.id })), 4);
});
