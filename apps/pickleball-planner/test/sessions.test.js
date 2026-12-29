import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';
import { tidy } from '../src/tidy.js';
import { addDays, isTime, oldest, today } from '../public/dates.js';

const day = n => addDays(today(), n);

/* Jo's group, with a venue and the details of a session there */
async function hall() {
	const { env, jo } = await group();
	const venue = { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: '25', notice: '36' };
	const { saved } = await jo.post('venues/save', venue);
	return { env, jo, venue: { ...venue, id: saved }, plan: { venue: saved, start: day(10) + 'T09:00', hours: '2', courts: '2', limit: '12', rate: '25', by: day(7) } };
}

test('an organiser creates a session and members can see it', async () => {
	const { env, jo, plan } = await hall(), sam = await join(env, 'Sam');
	const { saved, sessions } = await jo.post('sessions/save', plan);
	const { players } = sessions[0];
	assert.deepEqual(players.map(p => p.name), ['Jo']);
	assert.deepEqual(sessions, [{
		id: saved, start: plan.start, hours: 2, courts: 2, limit: 12, rate: 25, perPlayer: false, notice: 36, by: plan.by, finalised: false, cancelled: false, reason: '',
		venue: { id: plan.venue, name: 'Example Hall', address: '1 Sample St, Brisbane QLD' }, players, pending: [], out: [], late: [], paid: [], changes: ['Jo created the session'],
	}]);
	const [{ changes, ...seen }] = sessions;
	assert.deepEqual(changes, ['Jo created the session']);
	assert.deepEqual((await sam.me()).sessions, [seen]);
});

test('members and people without a name cannot change or see sessions', async () => {
	const { env, jo, plan } = await hall(), sam = await join(env, 'Sam'), stranger = phone(env);
	const { saved } = await jo.post('sessions/save', plan);
	assert.equal((await sam.post('sessions/save', plan)).status, 403);
	assert.equal((await sam.post('sessions/save', { ...plan, id: saved, courts: 1 })).status, 403);
	assert.equal((await stranger.post('sessions/save', plan)).status, 401);
	assert.equal((await stranger.me()).sessions, undefined);
	assert.equal((await stranger.code('rally')).sessions, undefined);
});

test('editing changes the details and everyone stays In', async () => {
	const { env, jo, plan } = await hall(), sam = await join(env, 'Sam');
	const { saved } = await jo.post('sessions/save', plan);
	await env.DB.prepare("INSERT INTO rsvps (id, session_id, member_id, status) VALUES ('r', ?, ?, 'in')").bind(saved, sam.id).run();
	const { sessions } = await jo.post('sessions/save', { ...plan, id: saved, start: day(11) + 'T18:37', limit: '8', courts: 1 });
	assert.equal(sessions.length, 1);
	assert.deepEqual([sessions[0].start, sessions[0].limit, sessions[0].courts], [day(11) + 'T18:37', 8, 1]);
	assert.equal((await env.DB.prepare('SELECT status FROM rsvps').first()).status, 'in');
});

test('a venue change does not affect sessions already created', async () => {
	const { jo, venue, plan } = await hall();
	const { saved } = await jo.post('sessions/save', plan);
	const read = async () => (await jo.me()).sessions.map(s => [s.rate, s.notice])[0];
	await jo.post('venues/save', { ...venue, rate: 40, notice: 2 });
	assert.deepEqual(await read(), [25, 36]);
	await jo.post('sessions/save', { ...plan, id: saved, courts: 3 });
	assert.deepEqual(await read(), [25, 36]);
	// Moving to another venue takes that venue's notice
	const other = await jo.post('venues/save', { ...venue, id: '', name: 'Other Hall', notice: 4 });
	await jo.post('sessions/save', { ...plan, id: saved, venue: other.saved });
	assert.deepEqual(await read(), [25, 4]);
});

test('a session can stay at an archived venue, but a new one cannot use it', async () => {
	const { jo, venue, plan } = await hall();
	const { saved } = await jo.post('sessions/save', plan);
	await jo.post('venues/save', { ...venue, id: '', name: 'Other Hall' });
	await jo.post('venues/archive', { id: venue.id });
	assert.equal((await jo.post('sessions/save', { ...plan, id: saved, courts: 1 })).status, 200);
	assert.equal((await jo.post('sessions/save', plan)).error, 'Choose a venue');
});

test('a finalised session cannot be edited', async () => {
	const { env, jo, plan } = await hall();
	const { saved } = await jo.post('sessions/save', plan);
	await env.DB.prepare('UPDATE sessions SET finalised = 1').run();
	const r = await jo.post('sessions/save', { ...plan, id: saved, courts: 5 });
	assert.equal(r.error, 'Reopen the cost first');
	assert.equal((await jo.me()).sessions[0].courts, 2);
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM changes').first()).n, 1);
});

test('a played session can still have its courts and price corrected', async () => {
	const { env, jo, plan } = await hall();
	const { saved } = await jo.post('sessions/save', plan);
	const start = day(-1) + 'T09:00', by = day(-3);
	await env.DB.prepare('UPDATE sessions SET starts_at = ?, rsvp_by = ?').bind(start, by).run();
	assert.equal((await jo.post('sessions/save', { ...plan, id: saved, start, by, courts: 1 })).status, 200);
	assert.equal((await jo.post('sessions/save', { ...plan, id: saved, start: day(-2) + 'T10:00', by })).status, 200);
});

test('a past session can be created, back to the oldest date kept', async () => {
	const { env, jo, plan } = await hall(), sam = await join(env, 'Sam');
	const start = oldest() + 'T09:00', past = { ...plan, start: isTime(start) ? start : day(-180) + 'T09:00', by: '' };
	const { saved: id } = await jo.post('sessions/save', past);
	await jo.post('players/add', { session: id, member: sam.id });
	const [s] = (await jo.post('sessions/finalise', { session: id, finalised: true })).sessions;
	assert.deepEqual([s.start, s.players.map(p => p.name), s.finalised], [past.start, ['Jo', 'Sam'], true]);
	await tidy(env.DB);
	assert.equal((await jo.me()).sessions.length, 1);
	assert.equal((await sam.post('sessions/save', past)).status, 403);
});

test('sessions are listed soonest first', async () => {
	const { jo, plan } = await hall();
	for (const n of [12, 9, 10]) await jo.post('sessions/save', { ...plan, start: day(n) + 'T09:00' });
	assert.deepEqual((await jo.me()).sessions.map(s => s.start.slice(0, 10)), [day(9), day(10), day(12)]);
});

test('every detail has to make sense', async () => {
	const { jo, plan } = await hall();
	for (const x of [
		{ start: day(-190) + 'T09:00', by: '' }, { start: 'soon' }, { start: null }, { venue: 'x' }, { venue: '' }, { courts: 0 }, { courts: 1.5 }, { courts: 21 }, { hours: 1.5 }, { hours: 13 },
		{ limit: 0 }, { limit: 'x' }, { limit: undefined }, { limit: 201 }, { rate: 'x' }, { rate: undefined }, { rate: 1001 }, { rate: -1 }, { by: 'soon' }, { by: day(-1) }, { by: day(11) },
	]) assert.equal((await jo.post('sessions/save', { ...plan, ...x })).status, 400, JSON.stringify(x));
	assert.equal((await jo.post('sessions/save', { ...plan, id: 'x' })).status, 404);
	assert.deepEqual((await jo.me()).sessions, []);
	assert.equal((await jo.post('sessions/save', { ...plan, courts: 1, limit: 8, rate: 0, by: day(10) })).status, 200);
});

test('the cost can be blank, per court hour or per player', async () => {
	const { jo, plan } = await hall();
	const { saved: id } = await jo.post('sessions/save', { ...plan, rate: '', perPlayer: true });
	const save = async more => {
		const [s] = (await jo.post('sessions/save', { ...plan, id, ...more })).sessions;
		return [s.rate, s.perPlayer];
	};
	assert.deepEqual((await jo.me()).sessions.map(s => [s.rate, s.perPlayer]), [[null, false]]);
	assert.deepEqual(await save({ rate: '7.50', perPlayer: true }), [7.5, true]);
	assert.deepEqual(await save({ rate: '7.50' }), [7.5, true]);
	assert.deepEqual(await save({ perPlayer: false }), [25, false]);
	assert.deepEqual(await save({ rate: '' }), [null, false]);
});

test('whoever creates a session is In, and stays Out after choosing that', async () => {
	const { env, jo, plan } = await hall();
	await join(env, 'Kat');
	const { saved: id, sessions } = await jo.post('sessions/save', plan);
	assert.deepEqual([sessions[0].players.map(p => p.name), sessions[0].pending], [['Jo'], []]);
	await jo.post('rsvp', { session: id, answer: 'out' });
	assert.deepEqual((await jo.post('sessions/save', { ...plan, id, courts: 1 })).sessions[0].players, []);
});
