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

const clean = code => (typeof code === 'string' ? code.trim().toLowerCase() : '');

/* Check a code and start a sign-in. The app code and the admin code both open the app. Returns what the phone keeps. */
export async function enterCode(db, env, request, { code }) {
	const app = clean(env.APP_CODE), admin = clean(env.ADMIN_CODE);
	if (app.length < 4 || admin.length < 4 || app === admin) throw new Oops(503, "The codes aren't set up yet");
	const client = await clientOf(request);
	await checkWait(db, client);
	const given = clean(code), role = given === admin ? 'admin' : given === app ? 'app' : '';
	if (!role) await wrongCode(db, client);
	await rightCode(db, client);
	const raw = crypto.randomUUID() + crypto.randomUUID();
	await db.prepare('INSERT INTO app_sign_ins (token, admin) VALUES (?, ?)').bind(await hash(raw), role === 'admin' ? 1 : 0).run();
	return raw;
}

/* Who is asking: { token, admin, person }. The person is empty until a name is picked. */
export async function session(db, request) {
	const raw = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
	const row = raw && await db.prepare(
		'SELECT s.token, s.admin, p.id, p.name FROM app_sign_ins s LEFT JOIN people p ON p.id = s.person_id WHERE s.token = ?',
	).bind(await hash(raw)).first();
	if (!row) throw new Oops(401, 'Enter the app code');
	return { token: row.token, admin: !!row.admin, person: row.id ? { id: row.id, name: row.name } : null };
}

export const needPerson = who => {
	if (!who.person) throw new Oops(401, 'Pick your name first');
	return who.person;
};

/* The member asking in a group. An admin can do anything an organiser can, in any group. */
export async function signedIn(db, request, groupId) {
	const who = await session(db, request), person = needPerson(who);
	const me = await db.prepare('SELECT id, name, organiser FROM members WHERE group_id = ? AND person_id = ? AND removed = 0').bind(groupId, person.id).first();
	if (me) return { id: me.id, name: me.name, organiser: !!me.organiser || who.admin, admin: who.admin };
	if (who.admin) return { id: null, name: person.name, organiser: true, admin: true };
	throw new Oops(403, "You're not in this group");
}

export const needOrganiser = who => {
	if (!who.organiser) throw new Oops(403, 'Only organisers can do that');
};

/* Adding expenses, marking payments and being done need a place in the group's list of people */
export const needMember = who => {
	if (!who.id) throw new Oops(409, 'Add yourself to this group first');
};
