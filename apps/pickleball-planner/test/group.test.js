import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';

const list = r => r.group.members.map(m => m.name + (m.organiser ? '*' : '')).sort();
const MEMBER = /^[a-z]+-[a-z]+-[a-z]+$/, ORGANISER = /^[a-z]+-[a-z]+-[a-z]+-[a-z]+$/;
const CHANGES = ['members/add', 'members/rename', 'members/organiser', 'members/remove', 'codes'];

test('only organisers can see or change the group', async () => {
	const { env } = await group(), sam = await join(env, 'Sam'), out = phone(env);
	assert.equal((await sam.get('group')).status, 403);
	assert.equal((await out.get('group')).status, 401);
	for (const path of CHANGES) {
		assert.equal((await sam.post(path, { id: sam.id, name: 'X', organiser: true, which: 'member', code: 'hacked' })).status, 403, path);
		assert.equal((await out.post(path)).status, 401, path);
	}
});

test('the organiser code alone is not enough without a name', async () => {
	const { env } = await group(), p = phone(env);
	await p.code('volley');
	assert.equal((await p.get('group')).status, 403);
});

test('organisers see both codes and everyone in the group', async () => {
	const { env, jo } = await group();
	await join(env, 'Sam');
	const r = await jo.get('group');
	assert.deepEqual(r.group.codes, { member: 'rally', organiser: 'volley' });
	assert.deepEqual(list(r), ['Jo*', 'Sam']);
});

test('add, rename and remove a member', async () => {
	const { jo } = await group();
	let r = await jo.post('members/add', { name: ' Kat ' });
	assert.deepEqual(list(r), ['Jo*', 'Kat']);
	const { id } = r.group.members.find(m => m.name === 'Kat');
	assert.equal((await jo.post('members/add', { name: 'kat' })).status, 409);
	assert.equal((await jo.post('members/rename', { id, name: 'JO' })).status, 409);
	assert.deepEqual(list(await jo.post('members/rename', { id, name: 'KAT' })), ['Jo*', 'KAT']);
	assert.deepEqual(list(await jo.post('members/remove', { id })), ['Jo*']);
	assert.equal((await jo.post('members/remove', { id })).status, 404);
	r = await jo.post('members/add', { name: 'Kat' });
	assert.deepEqual(list(r), ['Jo*', 'Kat']);
});

test('renaming yourself updates your own name', async () => {
	const { jo } = await group(), { me } = await jo.me();
	assert.equal((await jo.post('members/rename', { id: me.id, name: 'Joanne' })).me.name, 'Joanne');
});

test('there is always at least one organiser', async () => {
	const { env, jo } = await group(), { me } = await jo.me(), sam = await join(env, 'Sam');
	assert.equal((await jo.post('members/organiser', { id: me.id, organiser: false })).error, 'Keep at least one organiser');
	assert.deepEqual(list(await jo.post('members/organiser', { id: sam.id, organiser: true })), ['Jo*', 'Sam*']);
	const r = await jo.post('members/organiser', { id: me.id, organiser: false });
	assert.equal(r.role, 'member');
	assert.equal(r.group, undefined);
	assert.equal((await jo.get('group')).status, 403);
});

test('two organisers cannot remove each other at once', async () => {
	const { env, jo } = await group(), { me } = await jo.me(), sam = await join(env, 'Sam');
	await jo.post('members/organiser', { id: sam.id, organiser: true });
	await sam.code('volley');
	await sam.name({ id: sam.id });
	await Promise.all([jo.post('members/remove', { id: sam.id }), sam.post('members/remove', { id: me.id })]);
	const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE organiser = 1 AND removed = 0').first();
	assert.equal(n, 1);
});

test('removing an organiser, or taking the role away, makes a new organiser code', async () => {
	for (const [path, left] of [['members/remove', ['Jo*', 'Kat*']], ['members/organiser', ['Jo*', 'Kat*', 'Sam']]]) {
		const { env, jo } = await group(), sam = await join(env, 'Sam'), kat = await join(env, 'Kat');
		for (const p of [sam, kat]) {
			await jo.post('members/organiser', { id: p.id, organiser: true });
			await p.code('volley');
			await p.name({ id: p.id });
		}
		const r = await jo.post(path, { id: sam.id, organiser: false }), { organiser } = r.group.codes;
		assert.deepEqual(list(r), left);
		assert.match(organiser, ORGANISER);
		assert.equal(r.group.codes.member, 'rally');
		assert.equal(r.role, 'organiser');
		for (const p of [sam, kat]) assert.equal((await p.me()).role, '');
		assert.equal((await sam.code('volley')).status, 403);
		assert.equal((await kat.code(organiser)).role, 'organiser');
	}
});

test('you cannot remove yourself, and a removed member has to pick a name again', async () => {
	const { env, jo } = await group(), { me } = await jo.me(), sam = await join(env, 'Sam');
	assert.equal((await jo.post('members/remove', { id: me.id })).status, 409);
	await jo.post('members/remove', { id: sam.id });
	assert.equal((await sam.me()).me, null);
});

test('a new member code signs out members but not organisers', async () => {
	const { env, jo } = await group(), sam = await join(env, 'Sam');
	const { group: { codes: { member } } } = await jo.post('codes', { which: 'member' });
	assert.match(member, MEMBER);
	assert.equal((await sam.me()).role, '');
	assert.equal((await jo.me()).role, 'organiser');
	assert.equal((await sam.code('rally')).status, 403);
	assert.equal((await sam.code(member)).status, 200);
});

test('a new organiser code signs out the other organisers only', async () => {
	const { env, jo } = await group(), sam = await join(env, 'Sam'), kat = await join(env, 'Kat');
	await jo.post('members/organiser', { id: sam.id, organiser: true });
	await sam.code('volley');
	await sam.name({ id: sam.id });
	await jo.post('codes', { which: 'organiser' });
	assert.equal((await sam.me()).role, '');
	assert.equal((await jo.me()).role, 'organiser');
	assert.equal((await kat.me()).role, 'member');
});

test('codes cannot be typed, and an unknown kind is refused', async () => {
	const { jo } = await group();
	assert.equal((await jo.post('codes', { which: 'member', code: 'topspin' })).status, 409);
	assert.equal((await jo.post('codes', { which: 'other' })).status, 400);
	assert.deepEqual((await jo.get('group')).group.codes, { member: 'rally', organiser: 'volley' });
});
