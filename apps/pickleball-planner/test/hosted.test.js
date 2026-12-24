import test from 'node:test';
import assert from 'node:assert/strict';
import { phone } from './phone.js';
import { guest, session } from './session.js';
import { newRound, setLevel } from '../public/rounds.js';
import { tidy } from '../src/tidy.js';

const A = 'device-aaaaaaaaaaaa', B = 'device-bbbbbbbbbbbb';
const look = (p, id, device = '', version = '') => p.get(`hosted?id=${id}&device=${device}&version=${version}`);

/* A session with four players In, hosted by Jo */
async function hosting() {
	const s = await session(6, ['Sam', 'Kat', 'Ben', 'Lee']);
	for (const p of s.members) await s.say(p, 'in');
	const { saved } = await s.jo.post('hosted/start', { session: s.id, device: A });
	return { ...s, hosted: saved, state: (await look(s.jo, saved, A)).state };
}

test('hosting a session fills in its courts and the players who are in', async () => {
	const { env, id, jo, members: [sam, kat], say } = await session(3, ['Sam', 'Kat', 'Ben']);
	await say(sam, 'in');
	await guest(env, id, sam);
	await say(kat, 'in');
	await env.DB.prepare('UPDATE members SET level = 3 WHERE id = ?').bind(sam.id).run();
	const { saved, hosted } = await jo.post('hosted/start', { session: id, device: A });
	assert.deepEqual([hosted[0].session, hosted[0].host, hosted[0].rounds], [id, 'Jo', 0]);
	const { state, mine } = await look(jo, saved, A);
	assert.equal(mine, true);
	assert.deepEqual(state.players.map(p => [p.name, p.member, p.level]), [['Sam', sam.id, 3], ["Sam's guest", undefined, undefined], ['Kat', kat.id, undefined]]);
	assert.equal(state.courts.length, 2);
	// Starting it again gives the same one
	assert.equal((await jo.post('hosted/start', { session: id, device: B })).saved, saved);
});

test('an ad hoc session starts empty, and only organisers can host', async () => {
	const { jo, members: [sam] } = await session(4, ['Sam']);
	const { saved, hosted } = await jo.post('hosted/start', { device: A });
	assert.equal(hosted[0].session, null);
	assert.deepEqual((await look(jo, saved, A)).state.players, []);
	assert.notEqual((await jo.post('hosted/start', { device: A })).saved, saved);
	for (const path of ['start', 'save', 'take', 'delete']) assert.equal((await sam.post(`hosted/${path}`, { id: saved, device: B })).status, 403);
	assert.equal((await jo.post('hosted/start', { session: 'x', device: A })).status, 404);
	assert.equal((await jo.post('hosted/start', {})).status, 400);
});

test('players see this round and the last one, without skill levels', async () => {
	const { env, jo, members: [sam], hosted, state } = await hosting();
	let s = setLevel(state, state.players[0].id, 2);
	for (let i = 0; i < 3; i++) s = newRound(s, i);
	assert.deepEqual(await jo.post('hosted/save', { id: hosted, device: A, state: s }), { status: 200, set: null, saved: true });
	const seen = await look(sam, hosted);
	assert.deepEqual([seen.total, seen.state.rounds, seen.mine], [3, s.rounds.slice(1), false]);
	assert.doesNotMatch(JSON.stringify(seen), /level|mode|credit/);
	// Knowing the hosting phone's id isn't enough
	assert.equal((await look(sam, hosted, A)).mine, false);
	assert.equal((await look(sam, hosted, '', seen.version)).state, undefined);
	assert.equal((await look(phone(env), hosted)).status, 401);
	assert.equal((await sam.me()).members[0].level, undefined);
	assert.equal((await jo.me()).members.find(m => m.id === s.players[0].member).level, 2);
});

test('one phone hosts at a time, and another organiser can take over', async () => {
	const { env, jo, members: [sam], hosted, state } = await hosting();
	await jo.post('members/organiser', { id: sam.id, organiser: true });
	const pat = phone(env);
	await pat.code('volley');
	await pat.name({ id: sam.id });
	const save = (p, device, s) => p.post('hosted/save', { id: hosted, device, state: s });
	assert.equal((await save(pat, B, newRound(state, 1))).taken, 'Jo');
	const first = newRound(state, 1);
	await save(jo, A, first);
	const taken = await pat.post('hosted/take', { id: hosted, device: B });
	assert.deepEqual([taken.mine, taken.host, taken.state], [true, 'Sam', first]);
	assert.equal((await save(jo, A, state)).taken, 'Sam');
	assert.equal((await save(pat, B, newRound(first, 2))).saved, true);
	assert.equal((await look(jo, hosted, A)).total, 2);
});

test('a session that is not in the right shape is refused', async () => {
	const { jo, hosted, state } = await hosting();
	const bad = [null, {}, { ...state, players: [{ id: 'p1' }] }, { ...state, mode: 'x' }, { ...state, timer: null }, { ...state, rounds: [{}] },
		{ ...state, rounds: [{ resting: [], matches: [{ court: 'c1', a: [], b: [], games: [{ a: [], b: [], score: ['<b>', 1] }] }] }] },
		{ ...state, extra: 'x'.repeat(500001) }];
	for (const s of bad) assert.equal((await jo.post('hosted/save', { id: hosted, device: A, state: s })).status, 400);
	assert.deepEqual((await look(jo, hosted, A)).state, state);
});

test('hosted sessions go with their session, or after six months', async () => {
	const { env: { DB: db }, id, jo, hosted } = await hosting();
	const adhoc = (await jo.post('hosted/start', { device: A })).saved;
	await tidy(db);
	assert.equal((await jo.me()).hosted.length, 2);
	await db.prepare("UPDATE hosted SET starts_at = '2020-01-01T09:00'").run();
	await tidy(db);
	assert.deepEqual((await jo.me()).hosted.map(h => h.id), [hosted]);
	await jo.post('sessions/delete', { session: id });
	assert.equal((await look(jo, hosted, A)).status, 404);
	assert.equal((await jo.post('hosted/delete', { id: adhoc })).status, 404);
});
