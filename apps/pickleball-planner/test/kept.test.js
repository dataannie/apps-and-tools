import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from './phone.js';
import { at, day, session } from './session.js';

globalThis.localStorage = { getItem: () => null };

/* The app's own api.js, as a page on this person's phone. sent has each reply as the server sent it. */
let copies = 0;
async function page(env, phone) {
	const { api } = await import(`../public/api.js?${++copies}`), sent = [];
	const use = async (...ask) => {
		globalThis.fetch = async (path, { headers, method = 'GET', body }) => {
			const { status, set, ...reply } = await phone.send(method, path, body && JSON.parse(body), headers);
			sent.push(reply);
			return new Response(JSON.stringify(reply), { status });
		};
		return api(...ask);
	};
	return { use, sent, last: () => sent.at(-1), look: S => use('me', undefined, S.mark) };
}
const plain = ({ status, set, mark, saved, ...S }) => S;

/* Jo's group with one upcoming session and one from last week that Sam was in, both on Sam's page */
async function start() {
	const { env, jo, id, plan, members: [sam] } = await session(4, ['Sam']);
	const { saved: old } = await jo.post('sessions/save', { ...plan, start: day(-7) + 'T09:00', by: '' });
	await jo.post('players/add', { session: old, member: sam.id });
	const phone = await page(env, sam), S = await phone.use('me');
	return { env, jo, sam, id, old, plan, phone, S };
}

test('a page that has the latest is told so, and gets nothing else', async () => {
	const { phone, S, sam } = await start();
	assert.deepEqual(plain(S), plain(await sam.me()), 'the first load has every session');
	assert.deepEqual(await phone.look(S), { same: true });
});

test('a page keeps past sessions, and only gets them again when one changes', async () => {
	const { phone, S, sam, jo, id, old } = await start();
	assert.deepEqual(phone.last().past.sessions.map(s => s.id), [old]);
	await jo.post('rsvp', { session: id, answer: 'in' });
	let now = await phone.look(S);
	assert.deepEqual([phone.last().sessions.map(s => s.id), phone.last().past.sessions, phone.last().past.hosted], [[id], undefined, undefined]);
	assert.deepEqual(plain(now), plain(await sam.me()));
	await jo.post('sessions/finalise', { session: old, finalised: true });
	now = await phone.look(now);
	assert.equal(phone.last().past.sessions[0].finalised, true);
	assert.deepEqual(plain(now), plain(await sam.me()));
});

test('every change that shows on a page reaches it', async () => {
	const { env, phone, jo, sam, id, old, plan, ...first } = await start();
	const kat = await join(env, 'Kat'), device = 'device-aaaaaaaaaaaa', other = 'device-bbbbbbbbbbbb';
	const venue = { id: plan.venue, name: 'Example Hall', address: '2 Sample St, Brisbane QLD', rate: 25, notice: 36 };
	const jos = await page(env, jo);
	let S = await phone.look(first.S), J = await jos.use('me'), hosted, vote, extra;
	const steps = {
		'a new name': () => join(env, 'Lee'),
		'a renamed player': () => jo.post('members/rename', { id: sam.id, name: 'Samuel' }),
		'a removed player': async () => jo.post('members/remove', { id: (await jo.me()).members.find(m => m.name === 'Lee').id }),
		'a venue': () => jo.post('venues/save', venue),
		'a new session': async () => (extra = (await jo.post('sessions/save', { ...plan, ...at(12) })).saved),
		'a session moved to a past day': () => jo.post('sessions/save', { ...plan, id: extra, start: day(-3) + 'T09:00', by: '' }),
		'a deleted past session': () => jo.post('sessions/delete', { session: extra }),
		'an answer': () => kat.post('rsvp', { session: id, answer: 'in' }),
		'a cleared answer': () => kat.post('rsvp', { session: id, answer: '' }),
		'a player added to a past session': () => jo.post('players/add', { session: old, member: kat.id }),
		'a cancelled session': () => jo.post('sessions/cancel', { session: id, reason: 'Rain' }),
		'a restored session': () => jo.post('sessions/restore', { session: id }),
		'a finalised cost': () => jo.post('sessions/finalise', { session: old, finalised: true }),
		'a payment': () => jo.post('sessions/paid', { session: old, member: kat.id, paid: true }),
		'a vote': async () => (vote = (await jo.post('votes/save', { times: [at(3), at(4)] })).saved),
		'a vote answer': async () => kat.post('votes/answer', { time: (await kat.me()).votes[0].times[0].id, answer: 'yes' }),
		'a cleared vote answer': async () => kat.post('votes/answer', { time: (await kat.me()).votes[0].times[0].id, answer: '' }),
		'a cancelled vote': () => jo.post('votes/cancel', { vote }),
		'a hosted session': async () => (hosted = (await jo.post('hosted/start', { device })).saved),
		'a hosted past session': async () => (extra = (await jo.post('hosted/start', { session: old, device })).saved),
		'a new round': async () => {
			const { state } = await jo.get(`hosted?id=${hosted}&device=${device}`), p = state.players;
			return jo.post('hosted/save', { id: hosted, device, state: { ...state, players: [...p, { id: 'x1', name: 'Samuel', member: sam.id }], rounds: [{ resting: ['x1'], matches: [] }] } });
		},
		'an ended past session': async () => {
			const { state } = await jo.get(`hosted?id=${extra}&device=${device}`);
			return jo.post('hosted/save', { id: extra, device, state: { ...state, ended: true } });
		},
		'another host': async () => {
			await jo.post('members/organiser', { id: kat.id, organiser: true });
			await kat.code('volley');
			await kat.name({ id: kat.id });
			return kat.post('hosted/take', { id: hosted, device: other });
		},
		'a deleted hosted session': () => jo.post('hosted/delete', { id: hosted }),
	};
	for (const [what, change] of Object.entries(steps)) {
		const done = await change();
		if (done?.status) assert.equal(done.status, 200, what);
		for (const [who, own, last] of [[sam, phone, S], [jo, jos, J]]) {
			const next = await own.look(last), all = plain(await who.me());
			// Only organisers see venues, but the count is for the whole group
			assert.ok(!next.same, what);
			assert.deepEqual(plain(next), all, what);
			if (own === phone) S = next;
			else J = next;
		}
	}
});

test('a saved session that looks the same to everyone else counts as no change', async () => {
	const { jo, phone, S } = await start(), device = 'device-aaaaaaaaaaaa';
	const { saved } = await jo.post('hosted/start', { device }), now = await phone.look(S);
	const { state } = await jo.get(`hosted?id=${saved}&device=${device}`);
	await jo.post('hosted/save', { id: saved, device, state });
	assert.deepEqual(await phone.look(now), { same: true });
});

test('another day, person or role starts again', async t => {
	const { env, jo, phone, S, old } = await start(), kat = await join(env, 'Kat');
	const headers = { 'X-Seen': S.mark, 'X-Past': phone.last().past.mark };
	for (const p of [jo, kat]) {
		const reply = await p.send('GET', '/api/me', undefined, headers);
		assert.deepEqual([reply.same, reply.past.sessions.map(s => s.id)], [undefined, [old]]);
	}
	t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 60 * 60 * 1000 });
	await phone.look(S);
	assert.deepEqual(phone.last().past.sessions.map(s => s.id), [old]);
});

test("a slow reply never pairs a later mark with sessions from before it", async () => {
	const { api } = await import(`../public/api.js?${++copies}`), asked = [];
	globalThis.fetch = (path, { headers }) => new Promise(done => asked.push({ headers, reply: data => done(new Response(JSON.stringify(data))) }));
	const reply = (n, past) => ({ mark: 'm' + n, sessions: [], hosted: [], past: { mark: 'p' + n, ...(past && { sessions: [past], hosted: [] }) } });
	const slow = api('me'), quick = api('me');
	asked[1].reply(reply(2, 'new'));
	assert.deepEqual((await quick).sessions, ['new']);
	const next = api('me');
	assert.equal(asked[2].headers['X-Past'], 'p2');
	asked[0].reply(reply(1, 'old'));
	await slow;
	asked[2].reply(reply(2));
	assert.deepEqual((await next).sessions, ['new']);
});

test('a page from before there were marks gets every session together', async () => {
	const { sam, id, old } = await start(), S = await sam.me();
	assert.deepEqual([S.sessions.map(s => s.id), S.past], [[old, id], undefined]);
});

test('one player leaving is not counted as leaving with a guest', async () => {
	const { jo, sam, id } = await start();
	await sam.post('rsvp', { session: id, answer: 'in' });
	await sam.post('rsvp', { session: id, answer: 'out' });
	assert.equal((await jo.me()).sessions.find(s => s.id === id).changes[0], 'Sam is out');
});
