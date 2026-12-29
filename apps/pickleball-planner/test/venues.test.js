import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';
import { at, day } from './session.js';

const HALL = { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: '25.50', notice: '36' };

test('only organisers can see or change venues', async () => {
	const { env } = await group(), sam = await join(env, 'Sam');
	assert.equal((await sam.me()).venues, undefined);
	assert.equal((await sam.post('venues/save', HALL)).status, 403);
	assert.equal((await sam.post('venues/archive', { id: 'x' })).status, 403);
	assert.equal((await phone(env).me()).venues, undefined);
});

test('add and edit a venue', async () => {
	const { jo } = await group();
	let [v] = (await jo.post('venues/save', HALL)).venues;
	assert.deepEqual({ ...v, id: 0 }, { id: 0, name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25.5, notice: 36, booking: '', racquets: '', notes: '' });
	const r = await jo.post('venues/save', { ...v, name: 'Example Courts', rate: 0, notice: 0 });
	assert.equal(r.venues.length, 1);
	assert.deepEqual([r.venues[0].name, r.venues[0].rate, r.venues[0].notice], ['Example Courts', 0, 0]);
	assert.equal((await jo.post('venues/save', { ...HALL, id: 'nope' })).status, 404);
});

test('venues are listed in alphabetical order', async () => {
	const { jo } = await group();
	for (const name of ['beta', 'Alpha', 'Gamma']) await jo.post('venues/save', { ...HALL, name });
	assert.deepEqual((await jo.me()).venues.map(v => v.name), ['Alpha', 'beta', 'Gamma']);
});

test('every detail is needed and has to make sense', async () => {
	const { jo } = await group();
	for (const x of [{ name: ' ' }, { address: '' }, { rate: '' }, { rate: '-1' }, { rate: 'abc' }, { rate: null }, { rate: 1001 }, { notice: 721 }, { notice: [1] }])
		assert.equal((await jo.post('venues/save', { ...HALL, ...x })).status, 400, JSON.stringify(x));
	assert.deepEqual((await jo.me()).venues, []);
});

test('archive a venue but keep at least one', async () => {
	const { env, jo } = await group();
	await jo.post('venues/save', HALL);
	const { venues: [a, b] } = await jo.post('venues/save', { ...HALL, name: 'Other Hall' });
	assert.deepEqual((await jo.post('venues/archive', { id: a.id })).venues.map(v => v.name), ['Other Hall']);
	assert.equal((await jo.post('venues/archive', { id: b.id })).error, 'Keep at least one venue');
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM venues').first()).n, 2);
});

test('the cancellation notice can be left blank', async () => {
	const { jo } = await group();
	const { saved: id, venues } = await jo.post('venues/save', { ...HALL, notice: ' ' });
	assert.equal(venues[0].notice, null);
	assert.equal((await jo.post('venues/save', { ...HALL, id, notice: 0 })).venues[0].notice, 0);
	assert.equal((await jo.post('venues/save', { ...HALL, id, notice: null })).venues[0].notice, null);
	const plan = { venue: id, ...at(10), hours: 2, courts: 2, limit: 12, rate: 25, by: day(7) };
	const { saved } = await jo.post('sessions/save', plan);
	await jo.post('venues/save', { ...HALL, id, notice: 5 });
	assert.equal((await jo.post('sessions/save', { ...plan, id: saved })).sessions[0].notice, null);
	const { votes } = await jo.post('votes/save', { venue: id, times: [at(3), at(4)] });
	assert.equal(votes[0].times[0].venue.notice, 5);
});

test('booking, racquet hire and notes are kept until a form changes them', async () => {
	const { jo } = await group(), extra = { booking: ' https://example.com/book ', racquets: ' $10 ', notes: ' $20 before 4pm\r\n$25 after ' };
	const kept = async body => { const { venues: [v] } = await jo.post('venues/save', { ...HALL, ...body }); return [v.id, v.booking, v.racquets, v.notes]; };
	const [id, ...first] = await kept(extra);
	assert.deepEqual(first, ['https://example.com/book', '$10', '$20 before 4pm\n$25 after']);
	// Such as a page opened before there were any
	assert.deepEqual(await kept({ id }), [id, ...first]);
	assert.deepEqual(await kept({ id, booking: '', racquets: '', notes: '' }), [id, '', '', '']);
});

test('only the venues list has the new details', async () => {
	const { env, jo } = await group(), sam = await join(env, 'Sam');
	const { saved: venue } = await jo.post('venues/save', { ...HALL, booking: 'secret@example.com', racquets: 'secret', notes: 'secret' });
	await jo.post('sessions/save', { venue, ...at(10), hours: 2, courts: 2, limit: 12, rate: 25, by: day(7) });
	await jo.post('votes/save', { venue, times: [at(3), at(4)] });
	const seen = await sam.me();
	assert.equal(seen.sessions.length + seen.votes.length, 2);
	assert.doesNotMatch(JSON.stringify(seen), /secret/);
});
