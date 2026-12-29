import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone } from './phone.js';
import { addDays, today } from '../public/dates.js';

const day = n => addDays(today(), n), at = n => ({ start: day(n) + 'T09:00' });

/* Jo's group, with a venue and a vote between two times */
async function vote(names = ['Sam', 'Kat', 'Lee']) {
	const { env, jo } = await group();
	const { saved: venue } = await jo.post('venues/save', { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25, notice: 36 });
	const { saved: id, votes: [v] } = await jo.post('votes/save', { times: [at(10), at(11)] });
	const people = [];
	for (const n of names) people.push(await join(env, n));
	return { env, jo, venue, id, times: v.times, people, plan: { id, venue, start: at(10).start, hours: 2, courts: 1, limit: 6, rate: 25, by: day(7) } };
}
const say = (p, time, answer) => p.post('votes/answer', { time: time.id, answer });
/* A time as the form sends it */
const sent = t => ({ id: t.id, start: t.start, venue: t.venue?.id ?? '' });
const names = list => list.map(p => p.name);

test('a vote can start without venues, and add them later', async () => {
	const { jo, people: [sam], venue, times: [a, b], id } = await vote();
	assert.deepEqual((await jo.me()).votes[0].times.map(t => t.venue), [null, null]);
	await say(sam, a, 'yes');
	const { votes: [v] } = await jo.post('votes/save', { id, times: [{ ...sent(a), venue }, sent(b)] });
	assert.deepEqual(v.times.map(t => t.venue), [{ id: venue, name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25, notice: 36 }, null]);
	// A change of venue keeps the votes
	assert.deepEqual(v.times.map(t => [t.start, t.yes]), [[at(10).start, ['Sam']], [at(11).start, []]]);
});

test('each time has its own venue, and one time can be at two', async () => {
	const { jo, venue, id } = await vote();
	const { saved: other } = await jo.post('venues/save', { name: 'Riverside', address: '2 Sample St', rate: 30, notice: '' });
	const both = [{ ...at(10), venue }, { ...at(10), venue: other }];
	const { votes: [v] } = await jo.post('votes/save', { id, times: both });
	assert.deepEqual(v.times.map(t => [t.start, t.venue.name]), [[at(10).start, 'Example Hall'], [at(10).start, 'Riverside']]);
	assert.equal((await jo.post('votes/save', { times: [both[0], both[0]] })).error, 'Two times are the same');
	assert.equal((await jo.post('votes/save', { times: [both[0], { ...at(11), venue: 'x' }] })).error, 'Choose a venue');
});

test('a time keeps a venue that was removed, through to locking in', async () => {
	const { jo, venue, id, plan } = await vote();
	const { saved: other } = await jo.post('venues/save', { name: 'Riverside', address: '2 Sample St', rate: 30, notice: '' });
	const { votes: [v] } = await jo.post('votes/save', { id, times: [{ ...at(10), venue }, { ...at(11), venue: other }] });
	await jo.post('venues/archive', { id: venue });
	const kept = v.times.map(sent);
	assert.equal((await jo.post('votes/save', { id, times: kept })).status, 200);
	assert.equal((await jo.post('votes/save', { id, times: [kept[0], { ...kept[1], venue }] })).error, 'Choose a venue');
	assert.equal((await jo.post('sessions/save', { ...plan, time: kept[1].id })).error, 'Choose a venue');
	assert.equal((await jo.post('sessions/save', { ...plan, time: kept[0].id })).sessions[0].venue.id, venue);
});

test('a page from before each time had a venue can still save', async () => {
	const { jo, venue } = await vote();
	const { saved: id, votes } = await jo.post('votes/save', { venue, times: [at(3), at(4)] });
	const { times } = votes.find(v => v.id === id), name = r => r.votes.find(v => v.id === id).times.map(t => t.venue?.name);
	assert.deepEqual(times.map(t => t.venue.name), ['Example Hall', 'Example Hall']);
	assert.deepEqual(name(await jo.post('votes/save', { id, venue: '', times: times.map(({ id, start }) => ({ id, start })) })), ['Example Hall', 'Example Hall']);
});

test('members answer yes or no, change it, clear it, and see who said yes', async () => {
	const { people: [sam, kat], times: [a, b] } = await vote();
	await say(sam, a, 'yes');
	await say(sam, b, 'no');
	let { votes: [v] } = await say(kat, a, 'yes');
	assert.deepEqual(v.times.map(t => [t.yes, t.mine]), [[['Sam', 'Kat'], 'yes'], [[], '']]);
	assert.equal(v.voted, 2);
	assert.deepEqual((await sam.me()).votes[0].times.map(t => t.mine), ['yes', 'no']);
	// The same answer again keeps Sam's place. Changing it moves Sam to the end.
	assert.deepEqual((await say(sam, a, 'yes')).votes[0].times[0].yes, ['Sam', 'Kat']);
	await say(sam, a, 'no');
	assert.deepEqual((await say(sam, a, 'yes')).votes[0].times[0].yes, ['Kat', 'Sam']);
	({ votes: [v] } = await say(kat, a, ''));
	assert.deepEqual([v.times[0].yes, v.voted], [['Sam'], 1]);
});

test('changing a time clears that time only', async () => {
	const { env, jo, id, people: [sam], times: [a, b] } = await vote();
	await say(sam, a, 'yes');
	await say(sam, b, 'yes');
	const { votes: [v] } = await jo.post('votes/save', { id, times: [sent(a), { ...sent(b), ...at(12) }, at(13)] });
	assert.deepEqual(v.times.map(t => [t.start, t.yes]), [[at(10).start, ['Sam']], [at(12).start, []], [at(13).start, []]]);
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM votes').first()).n, 1);
	assert.equal((await say(sam, b, 'yes')).error, 'That time is no longer open for votes');
});

test('locking in without a limit puts every yes voter In', async () => {
	const { jo, times: [a], people: [sam, kat], plan } = await vote();
	for (const p of [sam, kat]) await say(p, a, 'yes');
	const [s] = (await jo.post('sessions/save', { ...plan, time: a.id, limit: '' })).sessions;
	assert.deepEqual([s.players.length, s.pending.length, s.limit], [2, 0, null]);
});

test('locking in puts yes voters In by voting order, up to the limit', async () => {
	const { env, jo, plan, people: [sam, kat, lee], times: [a, b] } = await vote();
	for (const p of [kat, lee, sam]) await say(p, a, 'yes');
	await say(jo, a, 'no');
	await say(jo, b, 'yes');
	const r = await jo.post('sessions/save', { ...plan, time: a.id, limit: 2 });
	assert.equal(r.saved, plan.id);
	assert.deepEqual(r.votes, []);
	const [s] = r.sessions;
	assert.deepEqual([names(s.players), names(s.pending), s.notice, s.start], [['Kat', 'Lee'], ['Sam'], 36, at(10).start]);
	for (const table of ['time_options', 'votes']) assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n, 0);
	// Locking in again changes nothing
	assert.equal((await jo.post('sessions/save', { ...plan, time: b.id })).status, 404);
	assert.equal((await jo.me()).sessions[0].players.length, 2);
	assert.equal((await say(sam, a, 'yes')).status, 404);
});

test('two organisers locking in at once give one session', async () => {
	const { env, jo, plan, people: [sam], times: [a, b] } = await vote();
	await say(sam, a, 'yes');
	await say(sam, b, 'yes');
	const out = await Promise.all([a, b].map(t => jo.post('sessions/save', { ...plan, time: t.id })));
	assert.ok(out.some(r => r.status === 200));
	const { sessions } = await jo.me();
	assert.deepEqual([sessions.length, names(sessions[0].players)], [1, ['Sam']]);
	assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM changes WHERE description LIKE '%locked in%'").first()).n, 1);
});

test('someone removed from the group is left out', async () => {
	const { jo, plan, people: [sam, kat], times: [a] } = await vote();
	await say(sam, a, 'yes');
	await say(kat, a, 'yes');
	await jo.post('members/remove', { id: sam.id });
	const { votes: [v] } = await jo.me();
	assert.deepEqual([v.times[0].yes, v.voted], [['Kat'], 1]);
	assert.deepEqual(names((await jo.post('sessions/save', { ...plan, time: a.id, limit: 1 })).sessions[0].players), ['Kat']);
});

test('only organisers start, edit or lock in, and only the group sees votes', async () => {
	const { env, id, plan, people: [sam], times } = await vote(), stranger = phone(env);
	assert.equal((await sam.post('votes/save', { times })).status, 403);
	assert.equal((await sam.post('votes/save', { id, times })).status, 403);
	assert.equal((await sam.post('sessions/save', { ...plan, time: times[0].id })).status, 403);
	assert.equal((await say(stranger, times[0], 'yes')).status, 401);
	await stranger.code('rally');
	assert.equal((await say(stranger, times[0], 'yes')).status, 401);
	assert.equal((await stranger.me()).votes, undefined);
});

test('the times have to make sense', async () => {
	const { jo, id, times, plan } = await vote();
	for (const bad of [undefined, [], [at(5)], [at(5), {}], [at(5), at(5)], [at(5), at(-1)], [at(5), { start: 'soon' }], [1, 2, 3, 4, 5, 6, 7].map(at)])
		assert.equal((await jo.post('votes/save', { times: bad })).status, 400, JSON.stringify(bad));
	assert.equal((await jo.post('votes/save', { times: times.map(t => ({ ...t, venue: 'x' })) })).status, 400);
	assert.equal((await jo.post('votes/save', { id: 'x', times })).status, 404);
	assert.equal((await say(jo, times[0], 'maybe')).status, 400);
	assert.equal((await jo.post('sessions/save', { ...plan, time: 'x' })).status, 404);
	assert.equal((await jo.post('sessions/save', plan)).status, 404);
	assert.deepEqual((await jo.me()).votes.map(v => v.id), [id]);
});
