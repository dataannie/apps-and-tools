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
const list = [{ a: ['Kat', 'Ben'], b: ['Lee', 'Pat'], score: [7, 11] }, { a: ['Kat', 'Lee'], b: ['Ben', 'Pat'], score: [9, 9] }, { a: ['Kat', 'Pat'], b: ['Ben', 'Lee'], score: null }];
const base = { role: 'organiser', me: { id: 'jo', name: 'Jo' }, hosted };
let asked;
globalThis.fetch = async path => {
	asked.push(String(path));
	const stats = String(path).includes('stats/mine') ? { mine: [{ id: 'a', rests: 0, games: [game] }] } : { sessions: 1, rounds: 1, games: 3, scored: 2, list, players: [] };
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

/* What each game in the list says, without the tags */
const rows = () => [...(/<ul class="played">([^]*?)<\/ul>/.exec(statsScreen())?.[1] ?? '').matchAll(/<li>([^]*?)<\/li>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

test("a session's games show who won, ties and games without a score", async () => {
	Object.assign(app, { tab: 'stats', statsFor: 'b' });
	await actions.statsOf('everyone');
	assert.deepEqual(rows(), ['Lee &amp; Pat Beat Kat &amp; Ben 11–7', 'Kat &amp; Lee Tied with Ben &amp; Pat 9–9', 'Kat &amp; Pat Against Ben &amp; Lee No score']);
	app.statsFor = '';
	assert.deepEqual(rows(), []);
});

test("a game without a score is listed in My stats but isn't in the results", () => {
	const games = [game, { ...game, score: null }];
	Object.assign(app, { S: { ...base, stats: { mine: [{ id: 'a', rests: 0, games }] } }, statsFor: 'a' });
	assert.deepEqual(rows(), ['W Against P3 11–7', '– Against P3 No score']);
	assert.match(statsScreen(), /Games<\/dt><dd>2<.*Won–lost<\/dt><dd>1–0</);
});
