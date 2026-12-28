import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that the Stats tab needs
globalThis.window = globalThis;
const taps = [], changes = [], saved = new Map();
globalThis.document = { addEventListener: (type, fn) => (type === 'click' ? taps : changes).push(fn), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
globalThis.addEventListener = () => {};
// The host's timers would keep the test running
globalThis.setInterval = () => {};
globalThis.scrollTo = () => {};

const { app, dataFor } = await import('../public/state.js');
const { openTab } = await import('../public/links.js');
const { actions, statsScreen } = await import('../public/stats.js');
const { actions: mine } = await import('../public/my-stats.js');

const hosted = ['a', 'b'].map((id, i) => ({ id, start: `2026-12-2${i}T18:30`, end: `2026-12-2${i}T20:30`, rounds: 1 }));
const game = { partners: [], opponents: [{ id: 'x', name: 'P3', unnamed: true }], score: [11, 7] };
const list = [{ a: ['Kat', 'Ben'], b: ['Lee', 'Pat'], score: [7, 11] }, { a: ['Kat', 'Lee'], b: ['Ben', 'Pat'], score: [9, 9] }, { a: ['Kat', 'Pat'], b: ['Ben', 'Lee'], score: null }];
const base = { role: 'organiser', me: { id: 'jo', name: 'Jo' }, hosted };
const players = [{ id: 'sam', name: 'Sam' }, { id: 'jo', name: 'Jo' }, { id: 'kat', name: 'Kat' }];
let asked;
globalThis.fetch = async path => {
	asked.push(String(path));
	const stats = String(path).includes('stats/mine') ? { mine: [{ id: 'a', rests: 0, games: [game] }], players } : { sessions: 1, rounds: 1, games: 3, scored: 2, list, players: [] };
	return new Response(JSON.stringify({ ...base, stats }), { headers: { 'Content-Type': 'application/json' } });
};
/* The option picked in a drop-down */
const pickedIn = id => /<option value="([^"]*)"[^>]* selected/.exec(new RegExp(`<select id="${id}"[^]*?</select>`).exec(statsScreen())?.[0] ?? '')?.[1] ?? '';
const picked = () => pickedIn(app.statsOf === 'mine' ? 'my-session' : 'stats-session');
const pick = async (id, value) => { for (const fn of changes) await fn({ target: { id, value, closest: () => null, matches: () => false, dataset: {} } }); };

test.beforeEach(() => {
	asked = [];
	saved.clear();
	Object.assign(app, { S: base, tab: 'sessions', open: 'a', statsOf: 'mine', statsFor: '', statsAs: '' });
});

test('an organiser can view My stats as another player, and keeps the session', async () => {
	await mine.myStats('a');
	assert.deepEqual([...statsScreen().matchAll(/<option[^>]*>([^<]*)/g)].slice(0, 3).map(m => m[1]), ['Jo (me)', 'Kat', 'Sam']);
	assert.ok(statsScreen().indexOf('id="stats-as"') < statsScreen().indexOf('id="my-session"'));
	await pick('stats-as', 'sam');
	assert.match(asked.at(-1), /mine\?player=sam$/);
	assert.deepEqual([pickedIn('stats-as'), picked()], ['sam', 'a']);
	// Opening the tab again, or a session's My stats, goes back to their own
	await openTab('stats');
	assert.match(asked.at(-1), /mine$/);
	assert.equal(pickedIn('stats-as'), '');
	await pick('stats-as', 'sam');
	app.tab = 'sessions';
	await mine.myStats('a');
	assert.match(asked.at(-1), /mine$/);
});

test("if a player's stats can't load, the last player stays picked", async () => {
	await mine.myStats('a');
	const { fetch } = globalThis, { getElementById } = document;
	// Somewhere for the message to go
	document.getElementById = () => ({ classList: { add() {}, remove() {} }, focus() {} });
	globalThis.fetch = async () => new Response('{"error":"No"}', { status: 404 });
	try {
		await pick('stats-as', 'sam');
	} finally {
		globalThis.fetch = fetch;
		document.getElementById = getElementById;
	}
	assert.equal(app.statsAs, '');
});

test("players and organisers in player view can't pick another player", async () => {
	await mine.myStats('a');
	saved.set('view', 'member');
	app.statsAs = 'sam';
	assert.doesNotMatch(statsScreen(), /stats-as/);
	assert.equal(dataFor('stats'), 'stats/mine');
	saved.clear();
	app.S = { ...app.S, role: 'member' };
	assert.doesNotMatch(statsScreen(), /stats-as/);
	assert.equal(dataFor('stats'), 'stats/mine');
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
	Object.assign(app, { S: { ...base, stats: { mine: [{ id: 'a', rests: 0, games }], players } }, statsFor: 'a' });
	assert.deepEqual(rows(), ['W Against P3 11–7', '– Against P3 No score']);
	assert.match(statsScreen(), /Games<\/dt><dd>2<.*Won–lost<\/dt><dd>1–0</);
});

/* Which sections are open, by their headings */
const open = () => [...statsScreen().matchAll(/<details[^>]* open><summary><h2>([^<]*)/g)].map(m => m[1]);
const tap = (section, isOpen) => taps.forEach(fn => fn({ target: { closest: what => (what === 'summary' ? { parentElement: { dataset: { section }, open: isOpen } } : null) } }));

test('only the first section starts open, and the phone remembers what was tapped', async () => {
	Object.assign(app, { tab: 'stats', statsOf: 'mine', statsFor: 'a' });
	app.S = { ...base, stats: { mine: [{ id: 'a', rests: 0, games: [game] }], players } };
	assert.deepEqual(open(), ['Games (by order of play)']);
	tap('my-people', false);
	tap('my-games', true);
	assert.deepEqual(open(), ['Partners and opponents']);
	await actions.statsOf('everyone');
	assert.deepEqual(open(), ['Games (by order of play)']);
});

test('someone with only unscored games is in Partners and opponents, with dashes for results', async () => {
	const lee = { id: 'lee', name: 'Lee' }, games = [{ partners: [lee], opponents: [{ id: 'kat', name: 'Kat' }], score: null }];
	Object.assign(app, { S: { ...base, stats: { mine: [{ id: 'a', rests: 0, games }], players: [] } }, statsFor: 'a' });
	assert.match(statsScreen(), /Lee<\/th><td>1<\/td><td>–<\/td><td>–<\/td>/);
});
