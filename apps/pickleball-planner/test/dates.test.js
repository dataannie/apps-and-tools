import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, callDay, isDate, isTime, monthDays, now, rsvpBy, showDay, showMonth, showRange, showTime } from '../public/dates.js';

// 28 December 2026 is a Monday
test('RSVP-by dates match the table in the spec', () => {
	for (const [session, start, notice, call, by] of [
		['Sat 9 am', '2027-01-09T09:00', 2, 'Fri 8 Jan', 'Thu 7 Jan'],
		['Sat 9 am', '2027-01-09T09:00', 36, 'Thu 7 Jan', 'Wed 6 Jan'],
		['Sun 9 am', '2027-01-10T09:00', 2, 'Fri 8 Jan', 'Thu 7 Jan'],
		['Mon 9 am', '2027-01-11T09:00', 2, 'Fri 8 Jan', 'Thu 7 Jan'],
		['Tue 6 pm', '2027-01-12T18:00', 2, 'Mon 11 Jan', 'Sun 10 Jan'],
	]) {
		assert.equal(showDay(callDay(start, notice)), call, `${session}, ${notice} hours`);
		assert.equal(showDay(rsvpBy(start, notice)), by, `${session}, ${notice} hours`);
	}
});

test('a deadline at 5 pm counts its own day, and one before 5 pm does not', () => {
	assert.equal(callDay('2027-01-12T19:00', 2), '2027-01-12');
	assert.equal(callDay('2027-01-12T18:59', 2), '2027-01-11');
});

test('dates and times read the way the spec shows them', () => {
	assert.equal(showDay('2026-12-28T18:30'), 'Mon 28 Dec');
	assert.equal(showRange({ start: '2026-12-28T18:30', hours: 2 }), '6:30pm-8:30pm');
	assert.equal(showRange({ start: '2026-12-28T23:00', hours: 2.5 }), '11:00pm-1:30am');
	assert.deepEqual(['00:05', '09:00', '12:00'].map(t => showTime('2026-12-28T' + t)), ['12:05am', '9:00am', '12:00pm']);
	assert.equal(now(Date.UTC(2026, 11, 31, 15, 30)), '2027-01-01T01:30');
});

test('months run from Monday and cross into the next year', () => {
	assert.equal(addMonths('2026-12', 1), '2027-01');
	assert.equal(addMonths('2027-01', -1), '2026-12');
	assert.equal(showMonth('2027-01'), 'January 2027');
	const { gap, dates } = monthDays('2027-01');
	assert.deepEqual([gap, dates.length, dates[0], dates[30]], [4, 31, '2027-01-01', '2027-01-31']);
	assert.equal(monthDays('2028-02').dates.length, 29);
});

test('only real dates and times are accepted', () => {
	assert.ok(isDate('2027-02-28') && isTime('2027-02-28T09:05'));
	for (const s of ['2027-02-30', '2027-13-01', '', null, 20270101, '2027-01-01T09:00']) assert.ok(!isDate(s), String(s));
	for (const s of ['2027-02-30T09:00', '2027-01-01T24:00', '2027-01-01T09:60', '2027-01-01', undefined]) assert.ok(!isTime(s), String(s));
});

test('with no known notice, there is no day to call or RSVP by', () => {
	assert.deepEqual([callDay('2027-01-02T09:00', null), rsvpBy('2027-01-02T09:00', null)], ['', '']);
});
