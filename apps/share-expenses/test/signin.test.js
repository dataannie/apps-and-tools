import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_CODE, APP_CODE, group, joined, phone, setup } from './phone.js';
import { MIGRATIONS, migrate } from '../src/schema.js';
import { fakeD1 } from './d1.js';

test('nothing works before the app code', async () => {
	const env = setup(), p = phone(env);
	assert.equal((await p.get('me')).status, 401);
	assert.equal((await p.post('groups/create', { name: 'Trip', currency: 'AUD' })).status, 401);
	assert.equal((await p.post('groups/join', { code: 'ABC' })).status, 401);
	assert.equal((await p.post('app/code', { code: 'wrong' })).status, 403);
	assert.equal((await p.get('me')).status, 401);
});

test('the app code opens the name list, in any case and with spaces around it', async () => {
	const env = setup(), p = phone(env);
	await p.signIn('Jo');
	const kat = phone(env, '2.2.2.2');
	await kat.signIn('Kat', `  ${APP_CODE.toUpperCase()} `);
	assert.equal((await kat.get('me')).person.name, 'Kat');
});

test('a right code says whether it was the admin code', async () => {
	const env = setup();
	assert.equal((await phone(env).post('app/code', { code: APP_CODE })).admin, false);
	assert.equal((await phone(env, '2.2.2.2').post('app/code', { code: ADMIN_CODE })).admin, true);
});

test('pick a listed name, or add a new one, and the phone is signed in', async () => {
	const env = setup(), jo = phone(env);
	const r = await jo.signIn('Jo');
	assert.deepEqual(r.person.name, 'Jo');
	assert.deepEqual(r.groups, []);
	const kat = phone(env, '2.2.2.2');
	assert.equal((await kat.signIn('jo')).person.name, 'Jo', 'the same person, whatever the case');
	assert.equal((await phone(env, '3.3.3.3').signIn('Sam')).person.name, 'Sam');
});

test('a name that is already listed has to be picked, not added', async () => {
	const env = setup();
	await phone(env).signIn('Jo');
	const p = phone(env, '2.2.2.2'), { token } = await p.post('app/code', { code: APP_CODE });
	assert.ok(token);
	const headers = { Authorization: `Bearer ${token}`, Origin: 'https://example.com' };
	const send = body => import('../src/worker.js').then(m => m.default.fetch(new Request('https://example.com/api/app/name', { method: 'POST', headers, body: JSON.stringify(body) }), env));
	assert.equal((await send({ name: 'jo' })).status, 409);
	assert.equal((await send({ id: 'nobody' })).status, 404);
	assert.equal((await send({ name: ' ' })).status, 400);
	assert.equal((await send({ name: 'Kat' })).status, 200);
});

test('wrong app codes make people wait, and the right one clears them', async () => {
	const env = setup(), p = phone(env, '9.9.9.9');
	for (let i = 0; i < 5; i++) assert.equal((await p.post('app/code', { code: 'nope' })).status, 403);
	const r = await p.post('app/code', { code: APP_CODE });
	assert.equal(r.status, 429);
	assert.match(r.error, /Wait 1 minute/);
	assert.equal((await phone(env, '8.8.8.8').post('app/code', { code: APP_CODE })).status, 200);
});

test('the codes are never in a reply and must be set up', async () => {
	const env = setup(), p = phone(env);
	await p.signIn('Jo');
	assert.doesNotMatch(JSON.stringify(await p.get('me')), new RegExp(`${APP_CODE}|${ADMIN_CODE}`));
	for (const bad of [{ APP_CODE: '' }, { ADMIN_CODE: undefined }, { ADMIN_CODE: APP_CODE.toUpperCase() }, { APP_CODE: 'abc' }]) {
		assert.equal((await phone({ ...env, ...bad }).post('app/code', { code: APP_CODE })).status, 503, JSON.stringify(bad));
	}
});

test('people only see the groups they made or joined', async () => {
	const { env, jo, id, code } = await group();
	const kat = await joined(env, code, 'Kat'), al = phone(env, '4.4.4.4');
	await al.create({ name: 'Flat', currency: 'AUD' }, 'Al');
	assert.deepEqual((await jo.get('me')).groups.map(g => g.name), ['Japan trip']);
	assert.deepEqual((await kat.get('me')).groups.map(g => g.id), [id]);
	assert.deepEqual((await al.get('me')).groups.map(g => g.name), ['Flat']);
	assert.equal((await al.in(id, 'state')).status, 403);
});

test('the same name in two groups is the same person', async () => {
	const { env, id, code } = await group();
	const kat = await joined(env, code, 'Kat'), other = phone(env, '5.5.5.5');
	const flat = (await other.create({ name: 'Flat', currency: 'AUD' }, 'Al')).id;
	await other.do(flat, 'members/add', { name: 'Kat' });
	assert.deepEqual((await kat.get('me')).groups.map(g => g.name).sort(), ['Flat', 'Japan trip']);
	assert.equal((await kat.in(flat, 'state')).me.name, 'Kat');
	void id;
});

test('without a PIN, anyone with the app code can pick any listed name', async () => {
	const { env, jo, id } = await group();
	const other = phone(env, '6.6.6.6');
	assert.equal((await other.signIn('Jo')).groups[0].id, id);
	assert.equal((await other.in(id, 'state')).me.organiser, true);
	void jo;
});

test('the admin code opens every group and does what an organiser does', async () => {
	const { env, id } = await group();
	const boss = phone(env, '7.7.7.7');
	const r = await boss.signIn('Annie', ADMIN_CODE);
	assert.equal(r.admin, true);
	assert.deepEqual(r.groups.map(g => g.name), ['Japan trip']);
	const state = (await boss.in(id, 'state')).body;
	assert.equal(state.me.organiser, true);
	assert.equal(state.me.id, null);
	assert.deepEqual(state.members.map(m => m.name), ['Jo'], 'not added to the group');
	assert.equal((await boss.do(id, 'members/add', { name: 'Sam' })).status, 200);
	assert.equal((await boss.do(id, 'status/archive', { archived: true })).status, 200);
});

test('an admin who is not in a group has to add themselves before spending', async () => {
	const { env, id } = await group();
	const boss = phone(env, '7.7.7.7');
	await boss.signIn('Annie', ADMIN_CODE);
	const spend = { title: 'Lunch', category: 'Food', date: '2027-01-02', paidBy: 'x', amount: 3000, split: { type: 'even', members: ['x'] } };
	assert.equal((await boss.do(id, 'expenses/save', spend)).status, 409);
	assert.equal((await boss.do(id, 'status/done', { done: true })).status, 409);
	await boss.do(id, 'members/add', { name: 'Annie' });
	const me = (await boss.in(id, 'state')).me;
	assert.equal(me.name, 'Annie');
	assert.equal(me.organiser, true);
});

test('only the admin code gives admin rights', async () => {
	const { env, id } = await group();
	const kat = phone(env, '7.7.7.7');
	await kat.signIn('Kat');
	assert.equal((await kat.get('me')).admin, false);
	assert.equal((await kat.in(id, 'state')).status, 403);
	assert.equal((await kat.post('groups/join', { code: 'x' })).status, 403);
});

test('creating a group makes its maker the organiser, under their own name', async () => {
	const env = setup(), p = phone(env);
	const { id } = await p.create(undefined, 'Kat');
	const s = (await p.in(id, 'state')).body;
	assert.equal(s.me.name, 'Kat');
	assert.equal(s.me.organiser, true);
});

test('changing your name changes it in every group', async () => {
	const { env, jo, id, code } = await group();
	const flat = (await jo.create({ name: 'Flat', currency: 'AUD' })).id;
	await joined(env, code, 'Kat');
	assert.equal((await jo.post('app/rename', { name: 'Kat' })).status, 409);
	const r = await jo.post('app/rename', { name: 'Joanna' });
	assert.equal(r.person.name, 'Joanna');
	for (const g of [id, flat]) assert.equal((await jo.in(g, 'state')).me.name, 'Joanna');
	assert.equal((await phone(env, '8.8.8.8').signIn('joanna')).person.name, 'Joanna');
});

test('signing out forgets the phone', async () => {
	const { env, jo } = await group();
	await jo.post('app/signout');
	assert.equal((await jo.get('me')).status, 401);
	assert.equal((await phone(env, '1.2.3.4').signIn('Jo')).groups.length, 1, 'the groups are still there');
});

test('leaving a group', async () => {
	const { env, jo, id, code } = await group();
	const kat = await joined(env, code, 'Kat');
	assert.equal((await jo.do(id, 'members/leave')).status, 409, 'the last organiser stays');
	assert.equal((await kat.do(id, 'members/leave')).status, 200);
	assert.deepEqual((await kat.get('me')).groups, []);
	assert.equal((await kat.in(id, 'state')).status, 403);
	assert.equal((await kat.join({ code })).status, 200, 'and can join again');
});

test('older groups keep their members, and each name becomes a person', async () => {
	const db = fakeD1();
	await migrate(db, MIGRATIONS.slice(0, 7)); // everything before the people tables
	await db.prepare("INSERT INTO groups (id, name, code, currency) VALUES ('g1', 'Old', 'ABCDEF', 'AUD'), ('g2', 'Older', 'GHJKMN', 'AUD')").run();
	await db.prepare("INSERT INTO members (id, group_id, name, organiser) VALUES ('m1', 'g1', 'Jo', 1), ('m2', 'g2', 'jo', 1), ('m3', 'g2', 'Sam', 0), ('m4', 'g2', 'Gone', 0)").run();
	await db.prepare("UPDATE members SET removed = 1 WHERE id = 'm4'").run();
	await migrate(db);
	const rows = (await db.prepare('SELECT m.id, p.name FROM members m LEFT JOIN people p ON p.id = m.person_id ORDER BY m.id').all()).results;
	assert.deepEqual(rows.map(r => r.name), ['Jo', 'Jo', 'Sam', null]);
	assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM people').first()).n, 2);
});

test('the invite gives the app code to people who are signed in, and never the admin code', async () => {
	const { env, jo, id } = await group();
	assert.equal((await phone(env, '2.2.2.2').get('invite')).status, 401, 'nothing before the code');
	const half = phone(env, '3.3.3.3');
	await half.post('app/code', { code: APP_CODE });
	assert.equal((await half.get('invite')).status, 401, 'nor before a name is picked');
	assert.deepEqual((await jo.get('invite')).body, { code: APP_CODE });
	const boss = phone(env, '4.4.4.4');
	await boss.signIn('Annie', ADMIN_CODE);
	assert.deepEqual((await boss.get('invite')).body, { code: APP_CODE }, 'an admin gets the app code too');
	const replies = [await jo.get('invite'), await boss.get('invite'), await boss.get('me'), await boss.get('home'), await boss.in(id, 'state'), await jo.post('app/rename', { name: 'Joanna' })];
	assert.doesNotMatch(JSON.stringify(replies), new RegExp(ADMIN_CODE));
});
	assert.equal((await phone({ ...env, APP_CODE: ' ab ' }, '5.5.5.5').signIn('Kim').then(() => 0)), 0);
});
