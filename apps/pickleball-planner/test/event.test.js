import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from './session.js';
import { phone, SITE } from './phone.js';
import worker from '../src/worker.js';
import { calendarFile } from '../src/event.js';

const s = { id: 'abc', start: '2027-01-02T09:00', hours: 2.5, venue: { name: 'Example Hall', address: '1 Sample St, Brisbane QLD' } };
const LINK = 'https://example.com/#session-abc';

test('the calendar file has UTC times, escaped text and short lines', () => {
	const file = calendarFile({ ...s, venue: { name: 'Hall; A', address: 'Übergrößenträger '.repeat(8) } }, LINK, '2026-12-24T09:00');
	assert.match(file, /DTSTART:20270101T230000Z\r\nDTEND:20270102T013000Z\r\n/);
	assert.match(file, /SUMMARY:Pickleball @ Hall\\; A\r\n/);
	assert.ok(file.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
	assert.ok(file.replaceAll('\r\n ', '').includes('LOCATION:Hall\\; A\\, ' + 'Übergrößenträger '.repeat(8)));
});

test('only the group can get the calendar file', async () => {
	const { env, jo, id, plan } = await session(4, []);
	const get = cookie => worker.fetch(new Request(`${SITE}/api/calendar?session=${id}`, { headers: { Cookie: cookie } }), env);
	assert.equal((await get('')).status, 401);
	assert.equal((await phone(env).get(`calendar?session=${id}`)).status, 401);
	const res = await get(jo.cookie());
	assert.equal(res.headers.get('Content-Type'), 'text/calendar; charset=utf-8');
	assert.equal(res.headers.get('Content-Disposition'), `inline; filename="pickleball-${plan.start.slice(0, 10)}.ics"`);
	assert.match(await res.text(), /SUMMARY:Pickleball @ Example Hall/);
	assert.equal((await jo.get('calendar?session=nope')).status, 404);
	await jo.post('sessions/cancel', { session: id });
	assert.equal((await jo.get(`calendar?session=${id}`)).status, 404);
});
