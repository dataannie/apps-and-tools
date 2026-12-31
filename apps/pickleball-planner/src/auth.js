import { Oops } from './http.js';
import { adminHash, findCode, firstCodes, hash } from './codes.js';

const COOKIE = '__Host-planner';
const YEAR = 365 * 24 * 60 * 60;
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

/* Count a try before the code is checked, so tries sent at the same moment can't share one count.
   The 5th one starts a wait, and each further one doubles it: 30 seconds, 1 minute, up to an hour. Returns the wait's end. */
async function countTry(db, client, now) {
	await db.prepare('DELETE FROM code_tries WHERE last_at < ?').bind(now - DAY).run();
	const row = await db.prepare(
		`INSERT INTO code_tries (client, wrong, last_at, wait_until) VALUES (?1, 1, ?2, 0)
		ON CONFLICT (client) DO UPDATE SET wrong = wrong + 1, last_at = ?2,
			wait_until = CASE WHEN wrong + 1 < ?3 THEN 0 ELSE ?2 + MIN(30000 * (1 << MIN(wrong + 1 - ?3, 7)), ?4) END
		WHERE wait_until <= ?2 RETURNING wait_until`,
	).bind(client, now, FREE_TRIES, HOUR).first();
	if (row) return row.wait_until;
	const { wait_until: until } = (await db.prepare('SELECT wait_until FROM code_tries WHERE client = ?').bind(client).first()) ?? { wait_until: now };
	const wait = Math.max(1, Math.ceil((until - now) / 60000));
	throw new Oops(429, `Too many tries. Wait ${wait} minute${wait > 1 ? 's' : ''}.`);
}

/* A right code doesn't count as a try. The wrong ones before it still do, so a group's own code can't be used to keep guessing another's. The super admin code clears them. */
const uncount = (db, client, admin, wait) => (admin ? db.prepare('DELETE FROM code_tries WHERE client = ?').bind(client) : db.prepare('UPDATE code_tries SET wrong = wrong - 1, wait_until = CASE wait_until WHEN ?2 THEN 0 ELSE wait_until END WHERE client = ?1').bind(client, wait));

const tokenIn = request => (request.headers.get('Cookie') ?? '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

const admin = (env, token) => ({ token, role: 'admin', admin: true, name: env.ADMIN_NAME || 'Super admin', group: '', me: null });

/* Who is asking: { token, role, group, me }, or null before a code is accepted. group is the id of the group they're in.
   The super admin has admin and their own name, and is never in a group. */
export async function signedIn(db, env, request) {
	const raw = tokenIn(request);
	if (!raw) return null;
	const token = await hash(raw);
	const row = await db.prepare(
		`SELECT s.role, s.group_id, s.admin, COALESCE(g.archived, 1) AS closed, g.version, m.id, m.name, m.organiser FROM sign_ins s
		LEFT JOIN play_groups g ON g.id = s.group_id
		LEFT JOIN members m ON m.id = s.member_id AND m.group_id = s.group_id AND m.removed = 0 WHERE s.token = ?`,
	).bind(token).first();
	if (!row) return null;
	if (row.admin) {
		if (row.admin !== await adminHash(env)) {
			await db.prepare('DELETE FROM sign_ins WHERE token = ?').bind(token).run();
			return null;
		}
		return admin(env, token);
	}
	// The group is archived, and the sign-in works again once it is restored. Or it was deleted.
	if (row.closed) return null;
	const who = { token, role: row.role, group: row.group_id, version: row.version, me: row.id ? { id: row.id, name: row.name } : null };
	// Someone who is no longer an organiser drops back to the member view
	if (who.role === 'organiser' && who.me && !row.organiser) {
		await db.prepare("UPDATE sign_ins SET role = 'member' WHERE token = ?").bind(token).run();
		who.role = 'member';
	}
	return who;
}

const noOrganiser = 'NOT EXISTS (SELECT 1 FROM members WHERE group_id = ? AND organiser = 1 AND removed = 0)';

/* What the page needs to show the join screen or the signed-in view */
export async function state(db, env, who) {
	const base = { test: env.APP_ENV !== 'live', role: who?.role ?? '', me: who?.me ?? null };
	if (!who) return base;
	if (who.admin) return { ...base, admin: true, name: who.name };
	const [open, { results }] = await Promise.all([
		db.prepare('SELECT id, name FROM play_groups WHERE id = ?').bind(who.group).first(),
		db.prepare(
			`SELECT id, name FROM members WHERE group_id = ? AND removed = 0 ${who.role === 'organiser' ? 'AND organiser = 1' : ''}`,
		).bind(who.group).all(),
	]);
	return { ...base, in: open, names: results, first: who.role === 'organiser' && !results.length };
}

/* Check a code and start a sign-in. Returns the cookie to set. */
export async function enterCode(db, env, request, { code }, now = Date.now()) {
	const client = await hash(network(request.headers.get('CF-Connecting-IP') ?? 'local'));
	await firstCodes(db, env);
	const wait = await countTry(db, client, now), found = await findCode(db, env, code);
	if (!found) throw new Oops(403, "That code doesn't match");
	if (found.archived) {
		await uncount(db, client, false, wait).run();
		throw new Oops(403, 'This group is archived');
	}
	const raw = crypto.randomUUID() + crypto.randomUUID(), token = await hash(raw), old = tokenIn(request);
	await db.batch([
		uncount(db, client, found.admin, wait),
		db.prepare('DELETE FROM sign_ins WHERE token = ?').bind(old ? await hash(old) : ''),
		// The database only takes the two group roles. A sign-in with admin set is the super admin's, whatever its role.
		db.prepare('INSERT INTO sign_ins (token, role, group_id, admin) VALUES (?, ?, ?, ?)').bind(token, found.role ?? 'organiser', found.group ?? '', found.admin ? await adminHash(env) : null),
	]);
	return { who: found.admin ? admin(env, token) : { token, role: found.role, group: found.group, me: null }, cookie: `${COOKIE}=${raw}; Path=/; Max-Age=${YEAR}; Secure; HttpOnly; SameSite=Lax` };
}

export const cleanName = name => {
	const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
	if (!n) throw new Oops(400, 'Add a name');
	if (n.length > 24) throw new Oops(400, 'Use 24 characters or fewer');
	return n;
};

/* Pick a name from the list by id, or add one by name */
export async function pickName(db, who, { id, name }) {
	if (!who || who.admin) throw new Oops(401, 'Enter a group code first');
	let me;
	if (id) {
		me = await db.prepare('SELECT id, name, organiser FROM members WHERE id = ? AND group_id = ? AND removed = 0').bind(String(id), who.group).first();
		if (!me) throw new Oops(404, 'That name is no longer listed');
		if (who.role === 'organiser' && !me.organiser) throw new Oops(403, 'Only organisers can use this code');
	} else if (who.role === 'organiser') me = await firstOrganiser(db, who, cleanName(name));
	else me = await addMember(db, who, name);
	await db.prepare('UPDATE sign_ins SET member_id = ? WHERE token = ?').bind(me.id, who.token).run();
	return { ...who, me: { id: me.id, name: me.name } };
}

/* Add someone to the group. Returns { id, name }. */
export async function addMember(db, who, typed) {
	const id = crypto.randomUUID(), name = cleanName(typed);
	const { meta } = await db.prepare('INSERT OR IGNORE INTO members (id, name, group_id) VALUES (?, ?, ?)').bind(id, name, who.group).run();
	if (!meta.changes) throw new Oops(409, 'That name is already listed');
	return { id, name };
}

/* The check for existing organisers is part of each write, so two people can't both be first */
async function firstOrganiser(db, { group }, name) {
	const [updated, added] = await db.batch([
		db.prepare(`UPDATE members SET organiser = 1 WHERE group_id = ? AND name = ? COLLATE NOCASE AND removed = 0 AND ${noOrganiser}`).bind(group, name, group),
		db.prepare(`INSERT INTO members (id, name, organiser, group_id) SELECT ?, ?, 1, ? WHERE ${noOrganiser}`).bind(crypto.randomUUID(), name, group, group),
	]);
	if (!updated.meta.changes && !added.meta.changes) throw new Oops(403, 'Only organisers can use this code');
	return db.prepare('SELECT id, name FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE AND removed = 0').bind(group, name).first();
}
