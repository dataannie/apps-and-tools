import { today } from '../public/dates.js';

/* A page sends back two marks with its requests. X-Seen is for everything it shows, and X-Past is for the sessions from
   before today, which it keeps. Each mark ends with a count that the database adds to with every change (schema.js), after
   the day and the person it was for. */
const about = who => `${[today(), who.role, who.group, who.me.id, encodeURIComponent(who.me.name)].join('/')}/`;

/* Whether the page already has the latest */
export const seen = (request, who) => !!who?.me && request.headers.get('X-Seen') === about(who) + who.version;

/* What the page has from before today. has is the count it was sent with, or -1. */
export function keptBy(request, who) {
	const sent = request.headers.get('X-Past'), start = about(who);
	return { day: today(), start, asked: sent !== null, has: sent?.startsWith(start) ? +sent.slice(start.length) : -1 };
}

/* The earliest time to read, for a query: today if the page has the rest, or everything. Bind group, then has and day.
   It's checked in the same read, so a change at the same moment is never missed. */
export const FROM = "(SELECT CASE past_version WHEN ? THEN ? ELSE '' END FROM play_groups WHERE id = ?)";
export const from = (who, kept) => [kept?.has ?? -1, kept?.day ?? '', who.group];

export const versions = async (db, who) => db.prepare('SELECT version, past_version AS past FROM play_groups WHERE id = ?').bind(who.group).first();

/* Add the marks to a reply. A page that asks gets sessions from before today apart, or only their mark if it has them.
   A page from before there were marks gets every session together. */
export function mark(reply, { day, start, asked, has }) {
	const { version, past } = reply.versions, KEPT = ['sessions', 'hosted'];
	delete reply.versions;
	reply.mark = start + version;
	if (!asked) return;
	reply.past = { mark: start + past };
	for (const name of KEPT) {
		if (past !== has) reply.past[name] = reply[name].filter(s => s.start < day);
		reply[name] = reply[name].filter(s => s.start >= day);
	}
}
