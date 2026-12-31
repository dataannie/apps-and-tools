import { today } from '../public/dates.js';

/* A page sends back the mark of what it shows as X-Seen. It ends with a count that the database adds to with every change (schema.js), after
   the day and the person it was for. */
const about = who => `${[today(), who.role, who.group, who.me.id, encodeURIComponent(who.me.name)].join('/')}/`;

/* Whether the page already has the latest */
export const seen = (request, who) => !!who?.me && request.headers.get('X-Seen') === about(who) + who.version;

export const keptBy = (request, who) => ({ start: about(who) });
export const versions = async (db, who) => db.prepare('SELECT version FROM play_groups WHERE id = ?').bind(who.group).first();

/* Add the mark to a reply */
export function mark(reply, { start }) {
	reply.mark = start + reply.versions.version;
	delete reply.versions;
}
