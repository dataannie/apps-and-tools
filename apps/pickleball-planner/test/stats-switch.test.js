import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that the Stats tab needs
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.addEventListener = () => {};
// The host's timers would keep the test running
globalThis.setInterval = () => {};
globalThis.scrollTo = () => {};

const { app } = await import('../public/state.js');
const { actions, statsScreen } = await import('../public/stats.js');
const { actions: mine } = await import('../public/my-stats.js');

const hosted = ['a', 'b'].map((id, i) => ({ id, start: `2026-12-2${i}T18:30`, end: `2026-12-2${i}T20:30`, rounds: 1 }));
const game = { partners: [], opponents: [{ id: 'x', name: 'P3', unnamed: true }], score: [11, 7] };
const base = { role: 'organiser', me: { id: 'jo', name: 'Jo' }, hosted };
let asked;
globalThis.fetch = async path => {
	asked.push(String(path));
	const stats = String(path).includes('stats/mine') ? { mine: [{ id: 'a', rests: 0, games: [game] }] } : { sessions: 1, rounds: 1, scored: 1, players: [] };
	return new Response(JSON.stringify({ ...base, stats }), { headers: { 'Content-Type': 'application/json' } });
};
const picked = () => /<option value="([^"]*)"[^>]* selected/.exec(statsScreen())?.[1] ?? '';

test.beforeEach(() => {
	asked = [];
	Object.assign(app, { S: base, tab: 'sessions', open: 'a', statsOf: 'mine', statsFor: '' });
});

test('switching between My stats and Everyone keeps the session', async () => {
	await mine.myStats('a');
	assert.equal(picked(), 'a');
	await actions.statsOf('everyone');
	assert.match(asked.at(-1), /session=a$/);
	assert.equal(picked(), 'a');
	await actions.statsOf('mine');
	assert.equal(picked(), 'a');
});

test("a session the organiser didn't play in shows all of their own, and is still picked for Everyone", async () => {
	Object.assign(app, { tab: 'stats', statsOf: 'everyone', statsFor: 'b' });
	await actions.statsOf('mine');
	assert.equal(picked(), '');
	assert.doesNotMatch(statsScreen(), /P3/);
	await actions.statsOf('everyone');
	assert.match(asked.at(-1), /session=b$/);
	assert.equal(picked(), 'b');
});
