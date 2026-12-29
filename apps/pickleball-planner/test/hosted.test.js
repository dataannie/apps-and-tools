import test from 'node:test';
import assert from 'node:assert/strict';
import { join, phone } from './phone.js';
import { day, guest, session } from './session.js';
import { addCourts, addPlayers, addScores, endSession, linkPlayers, newRound, renameCourt, renamePlayer, resumeSession, saveGame, setCourt, setLevel, setMode, setPlace, setTarget, showRound, sitOut } from '../public/rounds.js';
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
	await env.DB.prepare('UPDATE members SET level = 3, rank = 1.5 WHERE id = ?').bind(sam.id).run();
	const { saved, hosted } = await jo.post('hosted/start', { session: id, device: A });
	assert.deepEqual([hosted[0].session, hosted[0].host, hosted[0].rounds], [id, 'Jo', 0]);
	const { state, mine } = await look(jo, saved, A);
	assert.equal(mine, true);
	assert.deepEqual(state.players.map(p => [p.name, p.member, p.level, p.rank]), [['Sam', sam.id, 3, 1.5], ["Sam's guest", undefined, undefined, undefined], ['Kat', kat.id, undefined, undefined]]);
	assert.equal(state.courts.length, 2);
	// Starting it again gives the same one
	assert.equal((await jo.post('hosted/start', { session: id, device: B })).saved, saved);
});

test('a past session can be hosted, and its rounds move with its date', async () => {
	const { jo, plan } = await session(6, []);
	const past = n => ({ ...plan, start: day(n) + 'T09:00', by: '' });
	const { saved: id } = await jo.post('sessions/save', past(-30));
	const { saved, hosted } = await jo.post('hosted/start', { session: id, device: A });
	assert.deepEqual([hosted[0].id, hosted[0].start], [saved, past(-30).start]);
	assert.equal((await jo.post('sessions/save', { ...past(-31), id })).hosted[0].start, past(-31).start);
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

test('a clone is a new ad hoc session with the same players, courts and settings', async () => {
	const { env, jo, members: [sam, kat], hosted, state } = await hosting();
	let s = addPlayers(state, [{ name: 'P1' }]);
	s = setCourt(renameCourt(setTarget(setMode(s, 'teams'), 15), s.courts[0].id, 'Centre'), s.courts[0].id, { singles: true });
	s = newRound(newRound(s, 1), 2);
	const gone = s.players.find(p => p.member === kat.id).id;
	s = endSession(setCourt(sitOut(s, s.players[0].id, true), s.courts[1].id, { off: true }));
	await jo.post('hosted/save', { id: hosted, device: A, state: s });
	await env.DB.prepare("UPDATE members SET name = 'Sammy', level = 3 WHERE id = ?").bind(sam.id).run();
	await jo.post('members/remove', { id: kat.id });
	const { saved, hosted: all } = await jo.post('hosted/start', { from: hosted, device: B });
	assert.notEqual(saved, hosted);
	const h = all.find(x => x.id === saved), { state: copy, mine } = await look(jo, saved, B);
	assert.deepEqual([h.session, h.start.slice(0, 10), h.rounds, h.ended, mine], [null, day(0), 0, false, true]);
	assert.deepEqual(copy.players.map(p => [p.name, p.member, p.out]).sort(), [['Sammy', sam.id], ['Kat'], ...s.players.filter(p => p.member !== sam.id && p.id !== gone).map(p => [p.name, p.member])].map(([n, m]) => [n, m, undefined]).sort());
	assert.equal(copy.players.find(p => p.member === sam.id).level, 3);
	assert.deepEqual(copy.courts.map(c => [c.number, c.name, c.singles, c.off]), [[1, 'Centre', true, undefined], [2, undefined, undefined, undefined]]);
	assert.deepEqual([copy.mode, copy.target, copy.rounds, copy.ended], ['teams', 15, [], undefined]);
	const ids = addCourts(addPlayers(copy, [{ name: 'New' }]), 1);
	assert.equal(new Set([...ids.players, ...ids.courts].map(x => x.id)).size, ids.players.length + ids.courts.length);
	assert.equal((await jo.post('hosted/save', { id: saved, device: B, state: newRound(copy, 1) })).saved, true);
	// The original stays as it was
	assert.deepEqual((await look(jo, hosted, A)).state, s);
	assert.equal((await sam.post('hosted/start', { from: hosted, device: B })).status, 403);
	assert.equal((await jo.post('hosted/start', { from: 'x', device: B })).status, 404);
});

test('players see every round, without skill levels or ranks', async () => {
	const { env, jo, members: [sam], hosted, state } = await hosting();
	let s = setPlace(setLevel(state, state.players[0].id, 2), state.players[0].id, 1);
	for (let i = 0; i < 3; i++) s = newRound(s, i);
	assert.deepEqual(await jo.post('hosted/save', { id: hosted, device: A, state: s }), { status: 200, set: null, saved: true });
	const seen = await look(sam, hosted);
	assert.deepEqual([seen.total, seen.state.rounds, seen.mine], [3, s.rounds, false]);
	assert.doesNotMatch(JSON.stringify(seen), /level|rank|mode|credit/);
	await jo.post('hosted/save', { id: hosted, device: A, state: showRound(s, 1) });
	assert.equal((await look(sam, hosted)).state.on, 1);
	// Knowing the hosting phone's id isn't enough
	assert.equal((await look(sam, hosted, A)).mine, false);
	assert.equal((await look(sam, hosted, '', (await look(sam, hosted)).version)).state, undefined);
	assert.equal((await look(phone(env), hosted)).status, 401);
	assert.doesNotMatch(JSON.stringify((await sam.me()).members), /level|rank/);
	assert.equal((await jo.me()).members.find(m => m.id === s.players[0].member).level, 2);
});

test("today's card says where someone is in the current round", async () => {
	const { env, jo, members, hosted, state } = await hosting();
	const save = s => jo.post('hosted/save', { id: hosted, device: A, state: s });
	const spot = async p => (await p.me()).hosted[0].spot;
	const s = newRound({ ...state, courts: [{ ...state.courts[0], singles: true, name: 'Centre' }] }, 1);
	const isOn = (round, p) => [...round.matches[0].a, ...round.matches[0].b].includes(s.players.find(x => x.member === p.id).id);
	await save(s);
	// The session is days away
	for (const p of members) assert.equal(await spot(p), null);
	await env.DB.prepare('UPDATE hosted SET starts_at = ?').bind(day(0) + 'T09:00').run();
	for (const p of members) assert.deepEqual(await spot(p), isOn(s.rounds[0], p) ? { round: 1, court: 'Centre' } : { round: 1, rest: 'Resting' });
	assert.equal(await spot(jo), null);
	// The next round, then back to the one before
	const next = newRound(s, 2);
	await save(next);
	for (const p of members) assert.deepEqual(await spot(p), isOn(next.rounds[1], p) ? { round: 2, court: 'Centre' } : { round: 2, rest: 'Resting' });
	await save(showRound(next, 0));
	for (const p of members) assert.deepEqual(await spot(p), isOn(s.rounds[0], p) ? { round: 1, court: 'Centre' } : { round: 1, rest: 'Resting' });
	await save({ ...s, players: s.players.map(x => ({ ...x, out: true })), rounds: [{ matches: [], resting: [] }] });
	assert.deepEqual(await spot(members[0]), { round: 1, rest: 'Sitting out' });
	assert.equal('state' in (await jo.me()).hosted[0], false);
});

test('members keep their rank for next time, and a save only changes the ranks the host changed', async () => {
	const { env: { DB: db }, jo, hosted, state } = await hosting();
	const [sam, kat, ben] = state.players, save = s => jo.post('hosted/save', { id: hosted, device: A, state: s });
	const ranks = async () => Object.fromEntries((await db.prepare('SELECT name, rank FROM members WHERE rank IS NOT NULL ORDER BY rank').all()).results.map(m => [m.name, m.rank]));
	let s = setPlace(setPlace(state, sam.id, 1), kat.id, 1);
	await save(s);
	assert.deepEqual(Object.keys(await ranks()), ['Kat', 'Sam']);
	// Sam has been moved in another session since
	await db.prepare("UPDATE members SET rank = -5 WHERE name = 'Sam'").run();
	await save(s = setPlace(s, ben.id, 3));
	assert.deepEqual(Object.keys(await ranks()), ['Sam', 'Kat', 'Ben']);
	await save(setPlace(s, ben.id, null));
	assert.deepEqual(Object.keys(await ranks()), ['Sam', 'Kat']);
	// A phone that isn't hosting changes nothing
	await jo.post('hosted/save', { id: hosted, device: B, state: s });
	assert.deepEqual(Object.keys(await ranks()), ['Sam', 'Kat']);
});

test('new names join the group with the session, once each', async () => {
	const { jo, members: [sam] } = await session(4, ['Sam']);
	const { saved: hosted } = await jo.post('hosted/start', { device: A });
	const save = (state, device = A) => jo.post('hosted/save', { id: hosted, device, state });
	const group = async () => (await jo.me()).members.map(m => m.name).sort();
	const empty = (await look(jo, hosted, A)).state;
	let s = addPlayers(empty, [{ name: 'Kat', join: true }, { name: 'sam', join: true }, { name: 'P1' }, { name: 'Old' }]);
	s = setLevel(s, s.players[0].id, 3);
	// A phone that isn't hosting adds nobody
	assert.equal((await save(s, B)).taken, 'Jo');
	assert.deepEqual(await group(), ['Jo', 'Sam']);
	const { joined } = await save(s), kat = (await jo.me()).members.find(m => m.name === 'Kat');
	assert.deepEqual(joined, [{ id: 'p2', name: 'Kat', member: kat.id }, { id: 'p3', name: 'sam', member: sam.id }]);
	assert.equal(kat.level, 3);
	assert.deepEqual((await look(jo, hosted, A)).state, linkPlayers(s, joined));
	// The phone sends it again if it never got the reply
	assert.deepEqual((await save(s)).joined, joined);
	assert.deepEqual(await group(), ['Jo', 'Kat', 'Sam']);
	assert.equal((await save(linkPlayers(s, joined))).joined, undefined);
	// Sam goes by another name here, so the other Sam can't be the same member
	s = addPlayers(renamePlayer(linkPlayers(s, joined), 'p3', 'Sammy'), [{ name: 'Sam', join: true }]);
	assert.deepEqual((await save(s)).joined, [{ id: 'p6', name: 'Sam' }]);
	assert.deepEqual(await group(), ['Jo', 'Kat', 'Sam']);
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
	const bad = [null, {}, { ...state, players: [{ id: 'p1' }] }, { ...state, mode: 'x' }, { ...state, by: 'x' }, { ...state, ended: 'x' }, { ...state, players: [{ ...state.players[0], rank: '1' }] }, { ...state, players: [{ id: 'p1', name: 'Sam', join: 'x' }] }, { ...state, timer: null }, { ...state, rounds: [{}] },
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

/* A round with Sam, Kat, Ben and Lee on the one court, and how each of them would score it */
async function scoring() {
	const h = await hosting(), save = (state, got) => h.jo.post('hosted/save', { id: h.hosted, device: A, state, got });
	const s = newRound(h.state, 1), [m] = s.rounds[0].matches;
	await save(s);
	const send = (p, more) => p.post('hosted/score', { id: h.hosted, round: 0, court: m.court, game: 0, a: m.a, b: m.b, score: [11, 7], ...more });
	const waiting = async () => (await h.jo.get(`hosted/scores?id=${h.hosted}&device=${A}`)).scores;
	const seen = async p => (await look(p, h.hosted)).state.rounds[0].matches[0].games.map(g => g.score);
	return { ...h, s, m, save, send, waiting, seen };
}

test('a player can add a score for their own game, and the host takes it in', async () => {
	const { members: [sam, kat], env, hosted, s, m, save, send, waiting, seen } = await scoring();
	const before = (await look(kat, hosted)).version;
	assert.equal((await send(sam)).saved, true);
	// Everyone sees it before the hosting phone has it
	assert.deepEqual(await seen(kat), [[11, 7]]);
	assert.ok((await look(kat, hosted)).version > before);
	const [first] = await waiting();
	const next = addScores(s, [first]);
	assert.deepEqual(next.rounds[0].matches[0].games, [{ a: m.a, b: m.b, score: [11, 7] }]);
	await save(next, [first.id]);
	assert.deepEqual([await waiting(), await seen(kat)], [[], [[11, 7]]]);
	assert.equal((await send(kat, { game: 1, score: [9, 11], a: [m.a[0], m.b[0]], b: [m.a[1], m.b[1]] })).saved, true);
	assert.deepEqual(await seen(sam), [[11, 7], [9, 11]]);
	// Only the hosting phone gets them, and they go with the session
	assert.equal((await sam.get(`hosted/scores?id=${hosted}&device=${A}`)).status, 403);
	await env.DB.prepare('DELETE FROM hosted').run();
	assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM hosted_scores').first()).n, 0);
});

test('the first score for a game stays, and the host wins a clash', async () => {
	const { members: [sam, kat], s, m, save, send, waiting, seen } = await scoring();
	assert.deepEqual((await Promise.all([send(sam), send(kat, { score: [5, 11] })])).map(r => r.status).sort(), [200, 409]);
	assert.equal((await send(kat, { score: [5, 11] })).status, 409);
	// The host scored it without reception
	const own = saveGame(s, 0, m.court, 0, { a: m.a, b: m.b, score: [11, 2] });
	await save(own);
	assert.deepEqual(await seen(kat), [[11, 2]]);
	const late = await waiting();
	assert.equal(late.length, 1);
	assert.equal(addScores(own, late), own);
	await save(own, late.map(x => x.id));
	assert.deepEqual(await waiting(), []);
});

test('any player in a game can change its score, before or after the host has it', async () => {
	const { env, members: [sam, kat], s, m, save, send, waiting, seen } = await scoring();
	const game = (...score) => ({ a: m.a, b: m.b, score });
	await send(sam);
	assert.equal((await send(kat, { score: [11, 5], was: game(11, 7) })).saved, true);
	assert.deepEqual(await seen(sam), [[11, 5]]);
	// The hosting phone took in the first score before the change arrived
	const sent = await waiting(), one = addScores(s, sent.slice(0, 1));
	assert.deepEqual(addScores(one, sent.slice(1)).rounds[0].matches[0].games, [game(11, 5)]);
	await save(one, [sent[0].id]);
	assert.deepEqual(await seen(sam), [[11, 5]]);
	// A score the host entered can be changed too, along with who played with whom
	await save(saveGame(s, 0, m.court, 0, game(11, 2)), sent.map(x => x.id));
	assert.equal((await send(sam, { a: [m.a[0], m.b[0]], b: [m.a[1], m.b[1]], score: [3, 11], was: game(11, 2) })).saved, true);
	assert.deepEqual(await seen(kat), [[3, 11]]);
	assert.equal((await send(await join(env, 'Pat'), { was: game(11, 2) })).status, 403);
});

test('a change to a score that has changed since is refused', async () => {
	const { members: [sam, kat], s, m, save, send, waiting, seen } = await scoring();
	const game = (...score) => ({ a: m.a, b: m.b, score });
	await send(sam);
	const both = await Promise.all([send(sam, { score: [11, 5], was: game(11, 7) }), send(kat, { score: [11, 6], was: game(11, 7) })]);
	assert.deepEqual(both.map(r => r.status).sort(), [200, 409]);
	// Sending the same one twice is fine
	const [now] = await seen(sam);
	assert.equal((await send(sam, { score: now, was: game(11, 7) })).saved, true);
	assert.equal((await send(sam, { game: 1, was: game(11, 7) })).status, 409);
	// The host changed it without reception, so the host's stays
	const own = saveGame(s, 0, m.court, 0, game(11, 2));
	assert.equal(addScores(own, await waiting()), own);
	await save(own, (await waiting()).map(x => x.id));
	assert.deepEqual(await seen(kat), [[11, 2]]);
});

test('any player in a game can clear its score, unless it has changed since', async () => {
	const { env, members: [sam, kat], s, m, save, send, waiting, seen } = await scoring();
	const game = (...score) => ({ a: m.a, b: m.b, score }), clear = (p, was, more) => send(p, { a: [], b: [], score: [], was, ...more });
	await send(sam);
	await send(kat, { game: 1, score: [4, 11] });
	assert.equal((await clear(await join(env, 'Pat'), game(11, 7))).status, 403);
	assert.equal((await clear(kat, game(11, 6))).status, 409);
	assert.equal((await clear(kat, game(11, 7))).saved, true);
	// Game 2 is now game 1, and can be changed and added to
	assert.deepEqual(await seen(sam), [[4, 11]]);
	assert.equal((await send(sam, { score: [5, 11], was: game(4, 11) })).saved, true);
	assert.equal((await send(sam, { game: 1, score: [11, 9] })).saved, true);
	const sent = await waiting(), next = addScores(s, sent);
	assert.deepEqual(next.rounds[0].matches[0].games, [game(5, 11), game(11, 9)]);
	// The hosting phone can take them in part by part
	assert.deepEqual(addScores(addScores(s, sent.slice(0, 2)), sent.slice(2)), next);
	await save(next, sent.map(x => x.id));
	// Clearing one twice is fine
	for (let i = 0; i < 2; i++) assert.equal((await clear(kat, game(11, 9), { game: 1 })).saved, true);
	assert.deepEqual(await seen(sam), [[5, 11]]);
	// The host changed it without reception, so the host's stays
	assert.equal((await clear(sam, game(5, 11))).saved, true);
	assert.deepEqual(await seen(sam), []);
	const own = saveGame(next, 0, m.court, 0, game(11, 2));
	assert.deepEqual(addScores(own, await waiting()).rounds[0].matches[0].games[0], game(11, 2));
	assert.equal((await send(sam, { score: [] })).status, 400);
});

test("a score that doesn't fit the round is refused or left out", async () => {
	const { env, jo, s, m, members: [sam], save, send, waiting, seen } = await scoring();
	const pat = await join(env, 'Pat');
	assert.equal((await send(pat)).status, 403);
	assert.equal((await send(phone(env))).status, 401);
	assert.equal((await send(jo)).status, 403);
	for (const bad of [{ round: 5 }, { round: '0' }, { court: 'x' }, { game: 1 }]) assert.equal((await send(sam, bad)).status, 409);
	for (const bad of [{ score: [11] }, { score: [11, -1] }, { score: ['11', '7'] }, { score: 'x' }, { a: ['x', 'y'] }, { a: m.a, b: m.a }, { a: undefined }]) assert.equal((await send(sam, bad)).status, 400);
	assert.deepEqual(await waiting(), []);
	// The court got different players before the hosting phone had the score
	await send(sam);
	const other = structuredClone(s), [court] = other.rounds[0].matches;
	court.b = ['p8', 'p9'];
	other.players.push({ id: 'p8', name: 'Al' }, { id: 'p9', name: 'Di' });
	await save(other);
	assert.deepEqual(await seen(sam), []);
	assert.equal(addScores(other, await waiting()), other);
	if (court.a.includes(s.players.find(p => p.member === sam.id).id)) assert.equal((await send(sam, { b: court.b })).saved, true);
});

test('everyone sees that a session has ended, and players can still add scores', async () => {
	const { jo, members: [sam], hosted, s, save, send, seen } = await scoring();
	const ended = async p => [(await p.me()).hosted[0].ended, (await look(p, hosted)).state.ended];
	assert.deepEqual(await ended(sam), [false, undefined]);
	await save(endSession(s));
	for (const p of [jo, sam]) assert.deepEqual(await ended(p), [true, true]);
	assert.deepEqual((await look(sam, hosted)).state.rounds, s.rounds);
	await send(sam);
	assert.deepEqual(await seen(sam), [[11, 7]]);
	await save(resumeSession(endSession(s)));
	assert.deepEqual(await ended(sam), [false, undefined]);
});
