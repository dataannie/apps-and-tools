/* Brisbane dates and times as text, such as 2027-01-02T09:00 or 2026-12-31. Brisbane has no daylight
   saving, so it is always 10 hours ahead of UTC. The server uses this file too. */
const HOUR = 60 * 60 * 1000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parse = s => Date.parse((s.length === 10 ? s + 'T00:00' : s) + 'Z');
const print = ms => new Date(ms).toISOString().slice(0, 16);
const weekday = d => new Date(parse(d)).getUTCDay();
const pad = n => String(n).padStart(2, '0');

export const now = (at = Date.now()) => print(at + 10 * HOUR);
export const today = () => now().slice(0, 10);
export const addHours = (s, hours) => print(parse(s) + Math.round(hours * 60) * 60000);
export const addDays = (d, n) => print(parse(d) + n * 24 * HOUR).slice(0, 10);
export const nextHour = () => addHours(now().slice(0, 14) + '00', 1);

const real = (s, shape) => typeof s === 'string' && shape.test(s) && !Number.isNaN(parse(s)) && print(parse(s)).startsWith(s);
export const isDate = s => real(s, /^\d{4}-\d\d-\d\d$/);
export const isTime = s => real(s, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/);

/* Mon 28 Dec */
export const showDay = s => `${DAYS[weekday(s)]} ${+s.slice(8, 10)} ${MONTHS[s.slice(5, 7) - 1]}`;
/* 6:30pm */
export const showTime = s => `${s.slice(11, 13) % 12 || 12}:${s.slice(14, 16)}${s.slice(11, 13) < 12 ? 'am' : 'pm'}`;
/* 6:30pm-8:30pm */
export const showRange = s => `${showTime(s.start)}-${showTime(addHours(s.start, s.hours))}`;
export const isPast = s => addHours(s.start, s.hours) <= now();

/* Months are text such as 2026-12 */
export const addMonths = (month, n) => {
	const m = month.slice(0, 4) * 12 + +month.slice(5) - 1 + +n;
	return `${Math.floor(m / 12)}-${pad((m % 12) + 1)}`;
};
/* The earliest date kept. Anything before it is deleted. */
export const oldest = () => addMonths(today().slice(0, 7), -6) + today().slice(7);
export const showMonth = month =>
	new Date(parse(month + '-01')).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/* The dates in a month, and how many days of the week come before the 1st when weeks start on Monday */
export function monthDays(month) {
	const [y, m] = month.split('-').map(Number), length = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return { gap: (weekday(month + '-01') + 6) % 7, dates: Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`) };
}

/* The last weekday to call the venue. The deadline's own day counts only if the deadline is 5 pm or later.
   Public holidays are not considered. Empty if the notice isn't known. */
export function callDay(start, notice) {
	if (notice === null) return '';
	const deadline = addHours(start, -notice);
	let d = deadline.slice(0, 10);
	if (deadline.slice(11) < '17:00') d = addDays(d, -1);
	while (weekday(d) % 6 === 0) d = addDays(d, -1);
	return d;
}
/* RSVPs close at the end of the day before */
export const rsvpBy = (start, notice) => (notice === null ? '' : addDays(callDay(start, notice), -1));
