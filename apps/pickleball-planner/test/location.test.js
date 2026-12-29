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
const vote = { id: 'v1', voted: 0, times: [{ id: 't', start: '2030-01-05T09:00', venue, yes: [], mine: '' }, { id: 'u', start: '2030-01-05T09:00', venue: null, yes: [], mine: '' }] };
const page = (open, change = {}, role = 'player') => {
	app.S = { role, me: { id: 'a', name: 'Jo' }, sessions: [{ ...session, ...change }], votes: [vote], venues: [], hosted: [] };
	app.open = open;
	return openPage();
};
const card = html => html.match(/<a class="at"[^]*?<\/a>/)?.[0];

test('a session shows a location card, which opens the map', () => {
	const found = card(page('s'));
	assert.match(found, /<b>Smith &amp; Co Hall<\/b> <u>1 Sample St, Brisbane QLD<\/u>/);
	assert.ok(found.includes(`query=${encodeURIComponent('Smith & Co Hall, 1 Sample St, Brisbane QLD')}"`));
});

test('a vote shows the venue of each time, which opens the map, or says it is not decided', () => {
	const html = page('v1');
	assert.equal(card(html), undefined);
	assert.match(html, /<a class="map play-at" href="[^"]*query=Smith%20%26%20Co%20Hall%2C%201%20Sample[^"]*"[^>]*><svg[^]*?<u>Smith &amp; Co Hall<\/u><\/a>/);
	assert.match(html, /<br>Venue not decided<br>/);
});

test('the card shows the courts booked, and organisers see when to call the venue', () => {
	assert.match(page('s'), /<b>2 hours, 1 court booked<\/b><\/p>/);
	assert.match(page('s', { hours: 1, courts: 2, notice: 24 }, 'organiser'), /<b>1 hour, 2 courts booked<\/b><br>Call venue by Thu 3 Jan to cancel a court/);
	assert.doesNotMatch(page('s', { notice: 24 }), /Call venue/);
	assert.match(page('s', { cancelled: true }), /<b>2 hours, 1 court<\/b>/);
	assert.doesNotMatch(page('v1'), /booked/);
});

test('a venue opens to its details, and a booking link only goes to a website or an email', async () => {
	const { venuesScreen, bookingLink, actions } = await import('../public/venues.js');
	app.S = { role: 'organiser', venues: [{ ...venue, rate: 25, notice: null, booking: 'example.com/book', racquets: '', notes: 'Bring <b>balls</b>' }] };
	document.querySelector = () => ({ focus() {} });
	app.render = () => {};
	assert.doesNotMatch(venuesScreen(), /per court hour/);
	actions.venueOpen('v');
	const open = venuesScreen();
	assert.match(open, /aria-expanded="true"/);
	assert.match(open, /\$25 per court hour\nBring &lt;b&gt;balls/);
	assert.match(open, /href="https:\/\/example\.com\/book"/);
	assert.match(bookingLink('a@example.com'), /href="mailto:a@example\.com"/);
	for (const text of ['0400 000 000', 'javascript:alert(1)', 'javascript:a.b', 'mailto:a@b.c?x', 'ask at the desk']) assert.doesNotMatch(bookingLink(text), /href/, text);
});
