import test from 'node:test';
import assert from 'node:assert/strict';
import { choices, message } from '../public/messages.js';

const LINK = 'https://example.com/#session-1';
const person = name => ({ id: name, name, guest: false });
const s = more => ({
	start: '2099-01-03T09:00', hours: 2, courts: 1, rate: 25, perPlayer: false, limit: 4, by: '2099-01-01', cancelled: false, finalised: false, reason: '',
	venue: { name: 'Example Hall', address: '1 Sample St' }, players: [person('Sam')], pending: [], late: [], paid: [], ...more,
});
const vote = more => ({ times: [{ start: '2099-01-07T18:00', venue: { name: 'Example Hall' } }, { start: '2099-01-08T18:30', venue: { name: 'Riverside' } }], ...more });

test('session messages', () => {
	assert.equal(message('on', s(), LINK), `Pickleball is on: Sat 3 Jan, 9:00am-11:00am\nExample Hall, 1 Sample St\n1 player in. 3 spots left.\nRSVP by Thu 1 Jan:\n${LINK}`);
	assert.equal(message('moved', s(), LINK), `Pickleball has changed: Sat 3 Jan, 9:00am-11:00am\nExample Hall, 1 Sample St\nCan't make it? Update your RSVP by Thu 1 Jan:\n${LINK}`);
	assert.match(message('moved', s({ by: '2020-01-01' }), LINK), /Update your RSVP:/);
	assert.match(message('spot', s(), LINK), /^3 spots have opened for Sat 3 Jan, 9:00am\. /);
	assert.match(message('spot', s({ limit: 2 }), LINK), /^A spot has opened/);
	const pay = { by: '2020-01-01', finalised: true, players: [person('Sam'), person('Kat')] };
	assert.equal(message('pay', s({ ...pay, paid: ['Sam'] }), LINK), `Pickleball on Sat 3 Jan came to $25.00 each.\nStill to pay: Kat.\n${LINK}`);
	assert.match(message('pay', s({ ...pay, paid: ['Sam', 'Kat'] }), LINK), /Everyone has paid/);
});

test('the cost message has the price with the current players, ready for a PayID', () => {
	const players = [person('Sam'), person('Kat')];
	assert.equal(message('cost', s({ players }), LINK), 'Sat 3 Jan, 9:00am-11:00am @ Example Hall\n$25.00 per person, please PayID to ');
	assert.equal(message('cost', s({ players, finalised: true, late: [{ ...person('Lee'), released: '' }] }), LINK), 'Sat 3 Jan, 9:00am-11:00am @ Example Hall\n$16.70 per person, please PayID to ');
});

test('cancellations give the reason and any cost, without a link', () => {
	assert.equal(message('off', s({ cancelled: true, reason: 'Weather' }), LINK), 'Pickleball is cancelled: Sat 3 Jan, 9:00am-11:00am\nExample Hall\nReason: Weather\nPlease remove it from your calendar.');
	assert.match(message('off', s({ cancelled: true, finalised: true }), LINK), /The court cost still applies: \$50\.00 each\./);
	assert.match(message('off', s({ cancelled: true, finalised: true, rate: 10, perPlayer: true }), LINK), /The cost still applies: \$10\.00 each\./);
	assert.equal(message('unvote', vote({ reason: '' }), LINK), 'Pickleball vote cancelled: Wed 7 Jan, Thu 8 Jan');
});

test('without a limit, messages leave out the spots', () => {
	assert.match(message('on', s({ limit: null }), LINK), /\n1 player in\.\nRSVP/);
	assert.match(message('on', s({ limit: null, pending: [person('Kat')] }), LINK), /\n1 player in\. 1 pending\.\nRSVP/);
	assert.deepEqual(choices(s({ limit: null })), ['on', 'cost']);
});

test('vote messages list the times and venues', () => {
	assert.equal(message('vote', vote(), LINK), `Pickleball: which times suit?\n- Wed 7 Jan, 6:00pm at Example Hall\n- Thu 8 Jan, 6:30pm at Riverside\nPlease vote here:\n${LINK}`);
	assert.match(message('revote', vote({ times: [{ start: '2099-01-07T18:00', venue: null }] }), LINK), /^Pickleball vote updated:\n- Wed 7 Jan, 6:00pm\nPlease/);
});

test('the messages offered suit the session', () => {
	assert.deepEqual(choices(s()), ['on', 'spot', 'cost']);
	assert.deepEqual(choices(s({ limit: 1 })), ['on', 'cost']);
	assert.deepEqual(choices(s({ start: '2020-01-01T09:00' })), ['cost']);
	assert.deepEqual(choices(s({ finalised: true })), ['pay', 'cost']);
	assert.deepEqual(choices(s({ cancelled: true })), ['off']);
	assert.deepEqual(choices(s({ finalised: true, cancelled: true })), ['off', 'cost']);
	assert.deepEqual(choices(s({ players: [] })), ['on', 'spot']);
	for (const rate of [0, null]) assert.deepEqual(choices(s({ rate })), ['on', 'spot']);
});
