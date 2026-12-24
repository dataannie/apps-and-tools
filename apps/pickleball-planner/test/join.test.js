import test from 'node:test';
import assert from 'node:assert/strict';
import { enterCode, network } from '../src/auth.js';
import { migrate } from '../src/schema.js';
import { SITE, group, phone, setup } from './phone.js';

const names = r => r.names.map(n => n.name).sort();

test('no names show before the code', async () => {
	const { env } = await group();
	assert.deepEqual(await phone(env).me(), { status: 200, set: null, test: false, role: '', me: null });
});

test('a name needs a code first', async () => {
	assert.equal((await phone(setup()).name({ name: 'Sam' })).status, 401);
});

test('the organiser code creates the first organiser', async () => {
	const env = setup(), jo = phone(env);
	assert.equal((await jo.code('volley')).first, true);
	const r = await jo.name({ name: ' Jo ' });
	assert.equal(r.me.name, 'Jo');
	assert.equal(r.role, 'organiser');
	assert.equal(r.first, false);
});

test('a listed member can become the first organiser', async () => {
	const env = setup(), jo = phone(env), sam = phone(env);
	await sam.code('rally');
	const { me } = await sam.name({ name: 'Sam' });
	await jo.code('volley');
	assert.deepEqual((await jo.name({ name: 'sam' })).me, me);
});

test('two people cannot both be the first organiser', async () => {
	const env = setup(), a = phone(env), b = phone(env);
	await a.code('volley');
	await b.code('volley');
	const got = await Promise.all([a.name({ name: 'Ana' }), b.name({ name: 'Bo' })]);
	assert.deepEqual(got.map(r => r.status).sort(), [200, 403]);
});

test('the organiser code lists organisers only and refuses anyone else', async () => {
	const { env } = await group(), sam = phone(env);
	await sam.code('rally');
	const { me } = await sam.name({ name: 'Sam' });
	assert.deepEqual(names(await sam.me()), ['Jo', 'Sam']);
	assert.deepEqual(names(await sam.code('volley')), ['Jo']);
	assert.equal((await sam.name({ id: me.id })).status, 403);
	assert.equal((await sam.name({ name: 'Kat' })).status, 403);
	assert.equal((await sam.me()).me, null);
});

test('an organiser who joins with the member code gets the member view', async () => {
	const { env, jo } = await group(), { me } = await jo.me(), other = phone(env);
	await other.code('rally');
	assert.equal((await other.name({ id: me.id })).role, 'member');
});

test('someone who is no longer an organiser drops back to the member view', async () => {
	const { env, jo } = await group();
	await env.DB.prepare('UPDATE members SET organiser = 0').run();
	assert.equal((await jo.me()).role, 'member');
});

test('a removed member has to pick a name again', async () => {
	const { env, jo } = await group();
	await env.DB.prepare('UPDATE members SET removed = 1').run();
	assert.equal((await jo.me()).me, null);
});

test('the phone remembers the name, and codes ignore capitals and spaces', async () => {
	const { env } = await group(), sam = phone(env);
	assert.equal((await sam.code(' RALLY ')).role, 'member');
	await sam.name({ name: 'Sam' });
	assert.equal((await sam.me()).me.name, 'Sam');
});

test('names are checked', async () => {
	const { env } = await group(), sam = phone(env);
	await sam.code('rally');
	assert.equal((await sam.name({ name: 'JO' })).status, 409);
	assert.equal((await sam.name({ name: '  ' })).status, 400);
	assert.equal((await sam.name({ name: 'x'.repeat(25) })).status, 400);
	assert.equal((await sam.name({ id: 'nope' })).status, 404);
});

test('replies never include the codes, and the cookie is locked down', async () => {
	const { env, jo } = await group(), r = await phone(env).code('rally');
	assert.match(r.set, /Secure; HttpOnly; SameSite=Lax/);
	for (const x of [{ ...r, set: '' }, await jo.me()]) assert.doesNotMatch(JSON.stringify(x), /rally|volley/);
});

test('repeated wrong codes have to wait, even with the right code', async () => {
	const env = setup(), guess = phone(env);
	for (let i = 0; i < 5; i++) assert.equal((await guess.code('wrong' + i)).status, 403);
	const r = await guess.code('rally');
	assert.equal(r.status, 429);
	assert.match(r.error, /Wait 1 minute\./);
	assert.equal((await phone(env, '2.2.2.2').code('rally')).status, 200);
});

test('the wait doubles, stops at an hour and ends', async () => {
	const env = setup();
	await migrate(env.DB);
	const request = new Request(SITE);
	const go = (code, now) => enterCode(env.DB, env, request, { code }, now).then(() => 'in', e => e.status);
	let now = 1e12;
	for (let i = 0; i < 5; i++) await go('x', now);
	for (const secs of [30, 60, 120, 240, 480, 960, 1920, 3600, 3600]) {
		assert.equal(await go('rally', now + secs * 1000 - 1), 429, `${secs}`);
		now += secs * 1000;
		assert.equal(await go('x', now), 403, `${secs}`);
	}
	assert.equal(await go('rally', now + 3600 * 1000), 'in');
});

test('the member code keeps the count of wrong codes, and the organiser code clears it', async () => {
	const { env } = await group(), p = phone(env, '3.3.3.3');
	for (let i = 0; i < 4; i++) assert.equal((await p.code('wrong' + i)).status, 403);
	for (let i = 0; i < 3; i++) assert.equal((await p.code('rally')).status, 200);
	assert.equal((await p.code('volley')).status, 200);
	for (let i = 0; i < 4; i++) assert.equal((await p.code('wrong' + i)).status, 403);
	assert.equal((await p.code('rally')).status, 200);
	assert.equal((await p.code('wrong')).status, 403);
	assert.equal((await p.code('rally')).status, 429);
});

test('codes sent at the same moment are each counted', async () => {
	const env = setup();
	const got = await Promise.all(Array.from({ length: 30 }, (_, i) => phone(env).code('wrong' + i)));
	assert.equal(got.filter(r => r.status === 403).length, 5);
});

test('IPv6 addresses from one network share a count', async () => {
	assert.equal(network('1.2.3.4'), '1.2.3.4');
	for (const ip of ['2001:db8:5::1', '2001:0db8:0005:9:1:2:3:4', '2001:db8:5:ffff::']) assert.equal(network(ip), '2001:db8:5');
	assert.equal(network('2001:db8::1'), '2001:db8:0');
	assert.equal(network('::1'), '0:0:0');
	const env = setup();
	for (let i = 0; i < 5; i++) await phone(env, '2001:db8:5::' + i).code('wrong');
	assert.equal((await phone(env, '2001:db8:5:1::9').code('rally')).status, 429);
	assert.equal((await phone(env, '2001:db8:6::9').code('rally')).status, 200);
});

test('codes that are missing, short or the same are refused', async () => {
	for (const x of [{ MEMBER_CODE: undefined }, { MEMBER_CODE: 'abc' }, { MEMBER_CODE: 'Volley' }]) {
		const r = await phone({ ...setup(), ...x }).code('volley');
		assert.equal(r.status, 503);
	}
});

test('once saved, the codes come from the database', async () => {
	const { env } = await group();
	await env.DB.prepare("UPDATE settings SET value = 'newcode' WHERE key = 'member_code'").run();
	assert.equal((await phone(env).code('rally')).status, 403);
	assert.equal((await phone(env).code('newcode')).role, 'member');
});

test('other websites cannot send changes', async () => {
	assert.equal((await phone(setup()).code('rally', { Origin: 'https://evil.example' })).status, 403);
});
