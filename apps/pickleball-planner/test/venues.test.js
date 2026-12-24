import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';

const HALL = { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: '25.50', notice: '36' };

test('only organisers can see or change venues', async () => {
	const { env } = await group(), sam = await join(env, 'Sam');
	assert.equal((await sam.get('venues')).status, 403);
	assert.equal((await sam.post('venues/save', HALL)).status, 403);
	assert.equal((await sam.post('venues/archive', { id: 'x' })).status, 403);
	assert.equal((await phone(env).get('venues')).status, 401);
});

test('add and edit a venue', async () => {
	const { jo } = await group();
	let [v] = (await jo.post('venues/save', HALL)).venues;
	assert.deepEqual({ ...v, id: 0 }, { id: 0, name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25.5, notice: 36 });
	const r = await jo.post('venues/save', { ...v, name: 'Example Courts', rate: 0, notice: 0 });
	assert.equal(r.venues.length, 1);
	assert.deepEqual([r.venues[0].name, r.venues[0].rate, r.venues[0].notice], ['Example Courts', 0, 0]);
	assert.equal((await jo.post('venues/save', { ...HALL, id: 'nope' })).status, 404);
});

test('venues are listed in alphabetical order', async () => {
	const { jo } = await group();
	for (const name of ['beta', 'Alpha', 'Gamma']) await jo.post('venues/save', { ...HALL, name });
	assert.deepEqual((await jo.get('venues')).venues.map(v => v.name), ['Alpha', 'beta', 'Gamma']);
});

test('every detail is needed and has to make sense', async () => {
	const { jo } = await group();
	for (const x of [{ name: ' ' }, { address: '' }, { rate: '' }, { rate: '-1' }, { rate: 'abc' }, { rate: null }, { rate: 1001 }, { notice: '' }, { notice: 721 }, { notice: [1] }])
		assert.equal((await jo.post('venues/save', { ...HALL, ...x })).status, 400, JSON.stringify(x));
	assert.deepEqual((await jo.get('venues')).venues, []);
});

test('archive a venue but keep at least one', async () => {
	const { env, jo } = await group();
	await jo.post('venues/save', HALL);
	const { venues: [a, b] } = await jo.post('venues/save', { ...HALL, name: 'Other Hall' });
	assert.deepEqual((await jo.post('venues/archive', { id: a.id })).venues.map(v => v.name), ['Other Hall']);
	assert.equal((await jo.post('venues/archive', { id: b.id })).error, 'Keep at least one venue');
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM venues').first()).n, 2);
});
