import { Oops, hash } from './http.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FREE_TRIES = 5;

/* Who is trying codes. One home or mobile customer has a whole block of IPv6 addresses, so those count as one. */
export function network(ip) {
	if (!ip.includes(':')) return ip;
	const [start, end] = ip.split('::').map(part => (part ? part.split(':') : []));
	const all = end ? [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end] : start;
	return all.slice(0, 3).map(part => parseInt(part, 16).toString(16)).join(':');
}

export const clientOf = request => hash(network(request.headers.get('CF-Connecting-IP') ?? 'local'));

/* Throws while this client has to wait after wrong codes */
export async function checkWait(db, client, now = Date.now()) {
	await db.prepare('DELETE FROM code_tries WHERE last_at < ?').bind(now - DAY).run();
	const row = await db.prepare('SELECT wait_until FROM code_tries WHERE client = ?').bind(client).first();
	if (row && row.wait_until > now) {
		const wait = Math.max(1, Math.ceil((row.wait_until - now) / 60000));
		throw new Oops(429, `Too many tries. Wait ${wait} minute${wait > 1 ? 's' : ''}.`);
	}
}

/* The 5th wrong code starts a wait, and each further one doubles it: 30 seconds, 1 minute, up to an hour */
export async function wrongCode(db, client, now = Date.now()) {
	await db.prepare(
		`INSERT INTO code_tries (client, wrong, last_at, wait_until) VALUES (?1, 1, ?2, 0)
		ON CONFLICT (client) DO UPDATE SET wrong = wrong + 1, last_at = ?2,
			wait_until = CASE WHEN wrong + 1 < ?3 THEN 0 ELSE ?2 + MIN(30000 * (1 << MIN(wrong + 1 - ?3, 7)), ?4) END`,
	).bind(client, now, FREE_TRIES, HOUR).run();
	throw new Oops(403, "That code doesn't match");
}

export const rightCode = (db, client) => db.prepare('DELETE FROM code_tries WHERE client = ?').bind(client).run();

/* Start a sign-in for a member. Returns what the phone keeps. */
export async function signIn(db, memberId) {
	const raw = crypto.randomUUID() + crypto.randomUUID();
	await db.prepare('INSERT INTO sign_ins (token, member_id) VALUES (?, ?)').bind(await hash(raw), memberId).run();
	return raw;
}

/* The member asking in a group, or a refusal */
export async function signedIn(db, request, groupId) {
	const raw = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
	if (!raw) throw new Oops(401, 'Join the group first');
	const me = await db.prepare(
		`SELECT m.id, m.name, m.organiser FROM sign_ins s JOIN members m ON m.id = s.member_id
		WHERE s.token = ? AND m.group_id = ? AND m.removed = 0`,
	).bind(await hash(raw), groupId).first();
	if (!me) throw new Oops(401, 'Join the group first');
	return { id: me.id, name: me.name, organiser: !!me.organiser };
}

export const needOrganiser = who => {
	if (!who.organiser) throw new Oops(403, 'Only organisers can do that');
};
