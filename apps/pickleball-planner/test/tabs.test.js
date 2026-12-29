import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that the tabs need
globalThis.window = globalThis;
const coming = [];
let form = null, said = '';
const box = { set textContent(text) { said = text || said; } };
globalThis.document = { hidden: false, addEventListener: (type, fn) => type === 'visibilitychange' && coming.push(fn), getElementById: () => box, querySelector: () => form, querySelectorAll: () => [] };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => {};
globalThis.scrollTo = () => {};

const { app, send, update } = await import('../public/state.js');
const { openTab } = await import('../public/links.js');

/* Each request waits until the test answers it */
let asked;
globalThis.fetch = path => new Promise((done, fail) => asked.push({
	path, fail,
	reply: async (data, status = 200) => {
		done(new Response(JSON.stringify(data), { status }));
		await new Promise(next => setTimeout(next, 5));
	},
}));
const S = more => ({ role: 'organiser', me: { id: 'jo', name: 'Jo' }, sessions: [], votes: [], hosted: [], venues: [], ...more });
let shown;

test.beforeEach(() => {
	asked = [];
	shown = [];
	form = null;
	said = '';
	Object.assign(app, { S: S(), step: '', tab: 'stats', open: '', hosting: '', render: () => shown.push([app.tab, app.S.venues?.length]) });
});

test('Sessions and Venues open before the server answers, then show what changed', async () => {
	openTab('venues');
	assert.deepEqual(shown, [['venues', 0]]);
	assert.equal(asked[0].path, '/api/me');
	await asked[0].reply(S({ venues: [{ id: 'v' }] }));
	assert.deepEqual(shown, [['venues', 0], ['venues', 1]]);
	openTab('sessions');
	assert.deepEqual(shown.at(-1), ['sessions', 1]);
	await asked[1].reply(S({ venues: [{ id: 'v' }] }));
	assert.equal(shown.length, 3, 'nothing changed, so nothing is drawn again');
});

test('Stats and Group wait for their own data', async () => {
	app.tab = 'sessions';
	const opened = openTab('group');
	assert.deepEqual([app.tab, shown.length], ['sessions', 0]);
	await asked[0].reply(S({ group: {} }));
	await opened;
	assert.deepEqual([app.tab, shown.length], ['group', 1]);
});

test('an update never holds up a tap, or replaces what a later one brought back', async () => {
	app.tab = 'sessions';
	coming[0]();
	const saved = send('rsvp', {});
	assert.equal(asked.length, 2);
	await asked[1].reply(S({ sessions: ['new'] }));
	assert.equal(await saved, true);
	await asked[0].reply(S({ sessions: ['old'] }));
	assert.deepEqual(app.S.sessions, ['new']);
});

test('an update leaves an open form alone', async () => {
	app.tab = 'sessions';
	update();
	form = {};
	await asked[0].reply(S({ sessions: ['new'] }));
	assert.deepEqual([app.S.sessions, shown], [[], []]);
});

test("without reception the tab still opens, and a message says why it isn't up to date", async () => {
	const opened = openTab('sessions');
	asked[0].fail(new Error('offline'));
	await opened;
	assert.equal(app.tab, 'sessions');
	assert.match(said, /Can't connect/);
});
