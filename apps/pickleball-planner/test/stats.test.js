import test from 'node:test';
import assert from 'node:assert/strict';
import { join, phone } from './phone.js';
import { session } from './session.js';
import { addPlayers, newRound, saveGame } from '../public/rounds.js';
import { adjusted } from '../src/stats.js';

const A = 'device-aaaaaaaaaaaa';
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} is not ${y}`);

/* A hosted session on one court. Each round is scored with the first name's side on the first score, or left unscored. */
async function host(jo, people, scores, seed = 1) {
	const { saved: id } = await jo.post('hosted/start', { device: A });
	let { state: s } = await jo.get(`hosted?id=${id}&device=${A}&version=`);
	s = addPlayers(s, people);
	const first = s.players[0].id;
	scores.forEach((score, i) => {
		s = newRound(s, seed + i);
		const [{ court, a, b }] = s.rounds[i].matches;
		if (score) s = saveGame(s, i, court, 0, { a, b, score: b.includes(first) ? [...score].reverse() : score });
	});
	assert.equal((await jo.post('hosted/save', { id, device: A, state: s })).saved, true);
	return { id, s };
}
const four = ['Sam', 'Kat', 'Ben', 'Lee'];
const names = list => list.map(name => ({ name }));
const find = (stats, name) => stats.players.find(p => p.name === name);

test('only organisers can load stats', async () => {
	const { env, jo, members: [sam] } = await session(4, ['Sam']);
	await host(jo, names(four), [[11, 5]]);
	assert.equal((await jo.get('stats')).status, 200);
	const refused = await sam.get('stats');
	assert.deepEqual([refused.status, refused.stats], [403, undefined]);
	assert.equal((await phone(env).get('stats')).status, 401);
	assert.equal((await sam.me()).stats, undefined);
});

test('stats add up every hosted session, or one of them', async () => {
	const { jo } = await session(4, []);
	const one = await host(jo, names(four), [[11, 5], [11, 9], null]);
	const two = await host(jo, names([...four, 'Pat']), [[4, 11], [7, 7]], 9);
	const { stats: all } = await jo.get('stats');
	assert.deepEqual([all.sessions, all.rounds, all.scored, all.players.length], [2, 5, 4, 5]);
	const { stats } = await jo.get(`stats?session=${one.id}`);
	assert.deepEqual([stats.sessions, stats.rounds, stats.scored, stats.players.length], [1, 3, 2, 4]);
	const sam = find(stats, 'Sam');
	assert.deepEqual([sam.games, sam.rests, sam.won, sam.lost, sam.tied, sam.points], [3, 0, 2, 0, 0, 8]);
	// Three rounds, so three partnerships and six opponents met
	const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
	assert.deepEqual([sum(sam.partners), sum(sam.opponents)], [3, 6]);
	for (const p of all.players) assert.equal(p.games + p.rests, p.name === 'Pat' ? 2 : 5);
	assert.equal(all.players.reduce((n, p) => n + p.rests, 0), two.s.rounds.flatMap(r => r.resting).length);
	assert.equal((await jo.get('stats?session=x')).status, 404);
});

test("a player who changes name, or isn't linked to the group, stays one person", async () => {
	const { jo, members: [sam] } = await session(4, ['Sam']);
	await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Kat', 'Ben', 'Lee'])], [[11, 5]]);
	await jo.post('members/rename', { id: sam.id, name: 'Sammy' });
	await host(jo, names(['sammy', 'kat', 'Ben', 'Lee']), [[11, 5]]);
	const { stats } = await jo.get('stats');
	assert.deepEqual(stats.players.map(p => [p.name, p.games]), [['Sammy', 2], ['kat', 2], ['Ben', 2], ['Lee', 2]]);
	assert.equal(stats.players[0].member, sam.id);
});

test("someone with the new name of a member who was there too is someone else", async () => {
	const { jo, members: [sam] } = await session(4, ['Sam']);
	await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Sammy', 'Ben', 'Lee'])], [[11, 5]]);
	await jo.post('members/rename', { id: sam.id, name: 'Sammy' });
	assert.deepEqual((await jo.get('stats')).stats.players.map(p => [p.name, p.games]), [['Sammy', 1], ['Sammy', 1], ['Ben', 1], ['Lee', 1]]);
});

test('numbered players and guests are only listed for their own session', async () => {
	const { jo } = await session(4, []);
	const { id } = await host(jo, names(['Sam', "Sam's guest", 'P2', 'P3']), [[11, 5]]);
	await host(jo, names(['Sam', "Sam's guest", 'P2', 'P3']), [[11, 5]]);
	const { stats } = await jo.get('stats');
	assert.deepEqual(stats.players.map(p => [p.name, p.games, p.won]), [['Sam', 2, 2]]);
	assert.equal((await jo.get(`stats?session=${id}`)).stats.players.length, 4);
});

test("a score the hosting phone hasn't taken in yet counts, and someone who never played doesn't show", async () => {
	const { env, jo } = await session(4, []);
	const sam = await join(env, 'Sam');
	const { id, s } = await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Kat', 'Ben', 'Lee'])], [null]);
	const [{ court, a, b }] = s.rounds[0].matches;
	assert.equal((await sam.post('hosted/score', { id, round: 0, court, game: 0, a, b, score: [11, 3] })).saved, true);
	await jo.post('hosted/save', { id, device: A, state: addPlayers(s, names(['Late'])) });
	const { stats } = await jo.get('stats');
	assert.deepEqual([stats.scored, stats.players.length], [1, 4]);
});

test('one session lists its games in the order they were played, with or without a score', async () => {
	const { jo } = await session(4, []);
	const { id, s } = await host(jo, names(four), [[11, 5], null, [7, 7]]);
	const called = new Map(s.players.map(p => [p.id, p.name])), side = ids => ids.map(p => called.get(p));
	const { stats } = await jo.get(`stats?session=${id}`);
	assert.deepEqual(stats.list, s.rounds.map(({ matches: [{ a, b, games }] }) => ({ a: side(a), b: side(b), score: games[0]?.score ?? null })));
	assert.deepEqual([stats.games, stats.scored], [3, 2]);
	await host(jo, names(four), [[11, 5]]);
	const { stats: all } = await jo.get('stats');
	assert.deepEqual([all.list, all.games, all.scored], [[], 4, 3]);
});

test('no hosted rounds gives empty stats', async () => {
	const { jo } = await session(4, []);
	await jo.post('hosted/start', { device: A });
	assert.deepEqual((await jo.get('stats')).stats, { sessions: 0, rounds: 0, games: 0, scored: 0, list: [], players: [] });
});

test('adjusted ratings credit the player, not their partner', () => {
	// By hand: two players and one game won by 6, so each is 6 / (2 + 4) from the middle
	const [x, y] = adjusted([{ a: [0], b: [1], margin: 6 }], 2);
	near(x, 1);
	near(y, -1);
	// Player 0 is worth 6 points a game and everyone else is level
	const sides = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
	const r = adjusted(Array.from({ length: 30 }, (_, i) => ({ a: sides[i % 3][0], b: sides[i % 3][1], margin: 6 })), 4);
	assert.ok(r[0] > 4 && r.slice(1).every(v => v < 0 && v > -2));
	near(r[1], r[2]);
	near(r[2], r[3]);
	assert.deepEqual(adjusted([], 0), []);
});

test('a player gets their own results and nobody else\'s', async () => {
	const { env, jo } = await session(4, []);
	const sam = await join(env, 'Sam'), pat = await join(env, 'Pat');
	const { id, s } = await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Kat', 'Ben', 'P4'])], [[11, 5], [9, 11], null]);
	await host(jo, names(['Kat', 'Ben', 'Lee', 'Dee']), [[11, 5]]);
	const { stats } = await sam.get('stats/mine');
	assert.deepEqual([Object.keys(stats), stats.mine.length], [['mine'], 1]);
	const [one] = stats.mine;
	assert.deepEqual([one.id, one.rests, one.games.map(g => g.score)], [id, 0, [[11, 5], [9, 11], null]]);
	// Sam's side comes first, whichever side of the court that was
	const called = new Map(s.players.map(p => [p.id, p.name])), me = s.players[0].id;
	one.games.forEach((g, i) => {
		const [{ a, b }] = s.rounds[i].matches, [us, them] = a.includes(me) ? [a, b] : [b, a];
		assert.deepEqual([g.partners.map(p => p.name), g.opponents.map(p => p.name)], [us.filter(p => p !== me), them].map(side => side.map(p => called.get(p))));
	});
	assert.deepEqual((await pat.get('stats/mine')).stats, { mine: [] });
	assert.equal((await phone(env).get('stats/mine')).status, 401);
});

test("an organiser can get another player's results, and a player can't", async () => {
	const { env, jo } = await session(4, []);
	const sam = await join(env, 'Sam');
	const { id, s } = await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Kat', 'Ben', 'P4'])], [[11, 5], null]);
	await jo.post('hosted/save', { id, device: A, state: addPlayers(s, names(['Late'])) });
	const own = (await jo.get('stats/mine')).stats;
	assert.deepEqual(own, { mine: [], players: [{ id: sam.id, name: 'Sam' }, { id: 'kat', name: 'Kat' }, { id: 'ben', name: 'Ben' }] });
	const { mine } = (await sam.get('stats/mine')).stats;
	assert.deepEqual((await jo.get(`stats/mine?player=${sam.id}`)).stats.mine, mine);
	assert.deepEqual((await jo.get('stats/mine?player=kat')).stats.mine[0].games.length, 2);
	assert.equal((await jo.get('stats/mine?player=late')).status, 404);
	const refused = await sam.get('stats/mine?player=kat');
	assert.deepEqual([refused.status, refused.stats], [403, undefined]);
	assert.equal((await phone(env).get('stats/mine?player=kat')).status, 401);
});

test("a player who isn't linked to the group still gets their results, and rests count", async () => {
	const { env, jo } = await session(4, []);
	const sam = await join(env, 'Sam');
	await host(jo, names(['sam', 'Kat', 'Ben', 'Lee', 'Dee']), [null, null, null, null, null]);
	const { mine: [one] } = (await sam.get('stats/mine')).stats;
	assert.deepEqual([one.games.map(g => g.score), one.rests], [[null, null, null, null], 1]);
	assert.equal((await sam.me()).hosted[0].played, 1);
});

test('a session says whether this person had a round in it', async () => {
	const { env, jo } = await session(4, []);
	const sam = await join(env, 'Sam'), late = await join(env, 'Late');
	const { id, s } = await host(jo, [{ name: 'Sam', member: sam.id }, ...names(['Kat', 'Ben', 'Lee'])], [null]);
	await jo.post('hosted/save', { id, device: A, state: addPlayers(s, [{ name: 'Late', member: late.id }]) });
	const played = async p => (await p.me()).hosted.map(h => h.played);
	assert.deepEqual([await played(sam), await played(late), await played(jo)], [[1], [0], [0]]);
});
