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
	// Clearing old tries and reading this client's wait go in one trip
	const [, [row]] = (await db.batch([
		db.prepare('DELETE FROM code_tries WHERE last_at < ?').bind(now - DAY),
		db.prepare('SELECT wait_until FROM code_tries WHERE client = ?').bind(client),
	])).map(r => r.results);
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

export const rightCode = (db, client) => db.prepare('DELETE FROM code_tries WHERE client = ?').bind(client);

const clean = code => (typeof code === 'string' ? code.trim().toLowerCase() : '');

/* Check a code and start a sign-in. The app code and the admin code both open the app. Returns what the phone keeps. */
export async function enterCode(db, env, request, { code }) {
	const app = clean(env.APP_CODE), admin = clean(env.ADMIN_CODE);
	if (app.length < 4 || admin.length < 4 || app === admin) throw new Oops(503, "The codes aren't set up yet");
	const client = await clientOf(request);
	await checkWait(db, client);
	const given = clean(code), role = given === admin ? 'admin' : given === app ? 'app' : '';
	if (!role) await wrongCode(db, client);
	const raw = crypto.randomUUID() + crypto.randomUUID();
	// A right code clears this client's wrong tries, starts the sign-in and reads the names to pick from, in one trip
	const [,, names] = await db.batch([
		rightCode(db, client),
		db.prepare('INSERT INTO app_sign_ins (token, admin) VALUES (?, ?)').bind(await hash(raw), role === 'admin' ? 1 : 0),
		db.prepare('SELECT id, name FROM people WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE'),
	]);
	return { token: raw, admin: role === 'admin', people: names.results };
}

/* Who is asking: { token, admin, person }. The person is empty until a name is picked. */
export async function session(db, request) {
	const raw = bearer(request);
	const row = raw && await db.prepare(
		'SELECT s.token, s.admin, p.id, p.name FROM app_sign_ins s LEFT JOIN people p ON p.id = s.person_id WHERE s.token = ?',
	).bind(await hash(raw)).first();
	if (!row) throw new Oops(401, 'Enter the app code');
	return { token: row.token, admin: !!row.admin, person: row.id ? { id: row.id, name: row.name } : null };
}

const bearer = request => (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');

export const needPerson = who => {
	if (!who.person) throw new Oops(401, 'Pick your name first');
	return who.person;
};

/* The member asking in a group. An admin can do anything an organiser can, in any group. The check is one statement, so a read of the group can go in the same trip.
   check(row) turns what that statement returned into the person, or refuses. */
export async function signInCheck(db, request, groupId) {
	const raw = bearer(request);
	return {
		read: db.prepare(
			`SELECT s.admin, p.id AS pid, p.name AS pname, m.id AS mid, m.name AS mname, m.organiser,
				(SELECT deleted_at FROM groups WHERE id = ?1) AS gone
			FROM app_sign_ins s LEFT JOIN people p ON p.id = s.person_id
			LEFT JOIN members m ON m.person_id = p.id AND m.group_id = ?1 AND m.removed = 0
			WHERE s.token = ?2`,
		).bind(groupId, raw ? await hash(raw) : ''),
		check(row) {
			if (!row) throw new Oops(401, 'Enter the app code');
			const admin = !!row.admin;
			if (!row.pid) throw new Oops(401, 'Pick your name first');
			// A deleted group is gone for everyone except an admin, who can bring it back
			if (row.gone && !admin) throw new Oops(403, "You're not in this group");
			const deleted = !!row.gone;
			if (row.mid) return { id: row.mid, name: row.mname, organiser: !!row.organiser || admin, admin, deleted };
			if (admin) return { id: null, name: row.pname, organiser: true, admin: true, deleted };
			throw new Oops(403, "You're not in this group");
		},
	};
}

export async function signedIn(db, request, groupId) {
	const { read, check } = await signInCheck(db, request, groupId);
	return check(await read.first());
}

export const needAdmin = who => {
	if (!who.admin) throw new Oops(403, 'Only the admin can do that');
};

export const needOrganiser = who => {
	if (!who.organiser) throw new Oops(403, 'Only organisers can do that');
};

/* Adding expenses, marking payments and being done need a place in the group's list of people */
export const needMember = who => {
	if (!who.id) throw new Oops(409, 'Add yourself to this group first');
};

/* The app code, for someone signed in who wants to invite others. They know it already. The admin code is never sent. */
export function inviteCode(env, who) {
	needPerson(who);
	const code = typeof env.APP_CODE === 'string' ? env.APP_CODE.trim() : '';
	if (code.length < 4) throw new Oops(503, "The codes aren't set up yet");
	return { code };
}
