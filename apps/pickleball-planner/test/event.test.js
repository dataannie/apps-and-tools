import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from './session.js';
import { phone, SITE } from './phone.js';
import worker from '../src/worker.js';
import { calendarFile, googleLink } from '../public/event.js';

const s = { id: 'abc', start: '2027-01-02T09:00', hours: 2.5, venue: { name: 'Example Hall', address: '1 Sample St, Brisbane QLD' } };
const LINK = 'https://example.com/#session-abc';

test('Google Calendar gets the Brisbane times, the place and the link', () => {
	const q = new URL(googleLink(s, LINK)).searchParams;
	assert.deepEqual(['text', 'dates', 'ctz', 'location', 'details'].map(k => q.get(k)), [
		'Pickleball @ Example Hall', '20270102T090000/20270102T113000', 'Australia/Brisbane', 'Example Hall, 1 Sample St, Brisbane QLD', `RSVP: ${LINK}`]);
});

test('the calendar file has UTC times, escaped text and short lines', () => {
	const file = calendarFile({ ...s, venue: { name: 'Hall; A', address: 'Übergrößenträger '.repeat(8) } }, LINK, '2026-12-24T09:00');
	assert.match(file, /DTSTART:20270101T230000Z\r\nDTEND:20270102T013000Z\r\n/);
	assert.match(file, /SUMMARY:Pickleball @ Hall\\; A\r\n/);
	assert.ok(file.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
	assert.ok(file.replaceAll('\r\n ', '').includes('LOCATION:Hall\\; A\\, ' + 'Übergrößenträger '.repeat(8)));
});

test('only the group can get the calendar file', async () => {
	const { env, jo, id } = await session(4, []);
	const get = cookie => worker.fetch(new Request(`${SITE}/api/calendar?session=${id}`, { headers: { Cookie: cookie } }), env);
	assert.equal((await get('')).status, 401);
	assert.equal((await phone(env).get(`calendar?session=${id}`)).status, 401);
	const res = await get(jo.cookie());
	assert.equal(res.headers.get('Content-Type'), 'text/calendar; charset=utf-8');
	assert.match(await res.text(), /SUMMARY:Pickleball @ Example Hall/);
	assert.equal((await jo.get('calendar?session=nope')).status, 404);
	await jo.post('sessions/cancel', { session: id });
	assert.equal((await jo.get(`calendar?session=${id}`)).status, 404);
});
