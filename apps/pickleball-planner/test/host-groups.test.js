import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that hosting needs
globalThis.window = globalThis;
const saved = new Map(), timers = [], sent = [];
const el = { textContent: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document = { hidden: false, addEventListener: () => {}, getElementById: () => el, querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = new Proxy({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) }, { ownKeys: () => [...saved.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
globalThis.addEventListener = () => {};
globalThis.setInterval = (fn, ms) => timers.push({ fn, ms });
globalThis.scrollTo = () => {};
const copy = (id, group, at) => saved.set('host:' + id, JSON.stringify({ id, group, at: Date.now() + at, mine: true, unsaved: true, host: 'Jo', state: { rounds: [], players: [] } }));
copy('old', undefined, 0);
copy('two', 'second', 1);
let reply = () => ({ status: 200, body: { saved: true } });
globalThis.fetch = async (path, options) => {
	sent.push(options?.body ? JSON.parse(options.body).id : String(path));
	const { status, body } = reply();
	return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
};

const { app } = await import('../public/state.js');
const { page } = await import('../public/api.js');
const { openSaved, show } = await import('../public/host-store.js');
app.render = () => {};
const retry = async () => {
	timers.find(t => t.ms === 8000).fn();
	await new Promise(done => setTimeout(done, 20));
};
const unsent = id => JSON.parse(saved.get('host:' + id) ?? '{}').unsaved;
const open = id => { app.S = { role: 'organiser', me: { id: 'jo', name: 'Jo' }, in: { id, name: '' }, hosted: [] }; };

test("another group's hosted session keeps its unsent rounds", async () => {
	open('third');
	reply = () => ({ status: 404, body: { error: 'Not found' } });
	await show('two');
	assert.equal(app.hosting, '');
	assert.equal(unsent('two'), true);
});

test('without reception, only the open group shows', () => {
	saved.set('host-app', JSON.stringify({ me: { id: 'jo', name: 'Jo' }, members: [] }));
	assert.equal(openSaved(), true);
	assert.deepEqual([app.hosting, page.group, app.S.hosted.map(h => h.id)], ['old', 'first', ['old']]);
	saved.set('host-app', JSON.stringify({ me: { id: 'jo', name: 'Jo' }, in: { id: 'second', name: 'Two' }, members: [] }));
	assert.equal(openSaved(), true);
	assert.deepEqual([app.hosting, page.group, app.S.hosted.map(h => h.id)], ['two', 'second', ['two']]);
	app.hosting = '';
});

test('unsent rounds go to their own group once it is open', async () => {
	reply = () => ({ status: 412, body: { error: 'Another group is open now. Try again.' } });
	open('second');
	await retry();
	assert.equal(unsent('two'), true);
	reply = () => ({ status: 200, body: { saved: true } });
	sent.length = 0;
	open('second');
	await retry();
	assert.deepEqual([sent, unsent('two'), unsent('old')], [['two'], false, true]);
	sent.length = 0;
	open('first');
	await retry();
	assert.deepEqual([sent, unsent('old')], [['old'], false]);
});
