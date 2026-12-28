import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that the pages need
globalThis.window = globalThis;
const box = { addEventListener() {} };
globalThis.document = { ...box, getElementById: () => box, querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = { getItem: () => null };
globalThis.addEventListener = () => {};
// The host's timers would keep the test running
globalThis.setInterval = () => {};
globalThis.location = { hash: '', origin: 'https://example.com' };
const { app } = await import('../public/state.js');
const { openPage } = await import('../public/sessions.js');

const venue = { id: 'v', name: 'Smith & Co Hall', address: '1 Sample St, Brisbane QLD' };
const session = { id: 's', start: '2030-01-05T09:00', hours: 2, courts: 1, limit: 4, rate: 25, by: '', notice: null, venue, players: [], pending: [], out: [], late: [], paid: [], changes: [], finalised: false, cancelled: false, reason: '' };
const vote = { id: 'v1', venue, voted: 0, times: [{ id: 't', start: '2030-01-05T09:00', yes: [], mine: '' }] };
const page = open => {
	app.S = { role: 'player', me: { id: 'a', name: 'Jo' }, sessions: [session], votes: [vote, { ...vote, id: 'v2', venue: null }], venues: [], hosted: [] };
	app.open = open;
	return openPage();
};
const card = html => html.match(/<a class="location"[^]*?<\/a>/)?.[0];

test('a session and a vote show the same location card, which opens the map', () => {
	const found = card(page('s'));
	assert.match(found, /<b>Smith &amp; Co Hall<\/b> <u>1 Sample St, Brisbane QLD<\/u>/);
	assert.ok(found.includes(`query=${encodeURIComponent('Smith & Co Hall, 1 Sample St, Brisbane QLD')}"`));
	assert.equal(card(page('v1')), found);
});

test('a vote without a venue says so', () => {
	const html = page('v2');
	assert.equal(card(html), undefined);
	assert.match(html, /Venue not decided/);
});
