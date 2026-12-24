import { addHours } from './dates.js';

/* A session as a calendar entry. The server uses this file too. */
const place = ({ venue }) => [venue.name, venue.address].filter(Boolean).join(', ');
const name = s => `Pickleball @ ${s.venue.name}`;
/* 2027-01-02T09:00 becomes 20270102T090000 */
const stamp = time => time.replace(/[-:]/g, '') + '00';

export const googleLink = (s, link) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
	action: 'TEMPLATE', text: name(s), details: `RSVP: ${link}`, location: place(s),
	dates: `${stamp(s.start)}/${stamp(addHours(s.start, s.hours))}`, ctz: 'Australia/Brisbane',
});

/* Lines in a calendar file hold up to 75 bytes, and longer ones carry on after a space */
function fold(line) {
	const parts = [''], size = text => new TextEncoder().encode(text).length;
	for (const c of line) {
		if (size(parts.at(-1) + c) > 74) parts.push('');
		parts[parts.length - 1] += c;
	}
	return parts.join('\r\n ');
}
const text = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/* Brisbane is always 10 hours ahead of UTC */
const utc = time => stamp(addHours(time, -10)) + 'Z';

export const calendarFile = (s, link, now) => [
	'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pickleball planner//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
	`UID:${s.id}@pickleball-planner`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(s.start)}`, `DTEND:${utc(addHours(s.start, s.hours))}`,
	`SUMMARY:${text(name(s))}`, `LOCATION:${text(place(s))}`, `DESCRIPTION:${text(`RSVP: ${link}`)}`,
	'END:VEVENT', 'END:VCALENDAR', '',
].map(fold).join('\r\n');
