import { Oops } from './http.js';

const COOKIE = '__Host-planner';
const YEAR = 365 * 24 * 60 * 60;
const DAY = 24 * 60 * 60 * 1000;
const FREE_TRIES = 5;

const hash = async text =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');

export const sameCode = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* The two codes. They start as hosting secrets and move to the database on first use. */
export async function codes(db, env) {
	const read = async () => Object.fromEntries((await db.prepare('SELECT key, value FROM settings').all()).results.map(r => [r.key, r.value]));
	let saved = await read();
	if (!saved.member_code || !saved.organiser_code) {
		const member = (env.MEMBER_CODE ?? '').trim(), organiser = (env.ORGANISER_CODE ?? '').trim();
		if (member.length < 4 || organiser.length < 4 || sameCode(member, organiser)) throw new Oops(503, "The codes aren't set up yet");
		const save = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
		await db.batch([save.bind('member_code', member), save.bind('organiser_code', organiser)]);
		saved = await read();
	}
	return { member: saved.member_code, organiser: saved.organiser_code };
}

/* After 5 wrong codes, each further one doubles the wait: 30 seconds, 1 minute, up to an hour */
async function checkTries(db, client, now) {
	const row = await db.prepare('SELECT wait_until FROM code_tries WHERE client = ?').bind(client).first();
	const wait = Math.ceil(((row?.wait_until ?? 0) - now) / 60000);
	if (wait > 0) throw new Oops(429, `Too many tries. Wait ${wait} minute${wait > 1 ? 's' : ''}.`);
}

async function countWrong(db, client, now) {
	await db.prepare('DELETE FROM code_tries WHERE last_at < ?').bind(now - DAY).run();
	const { wrong } = await db.prepare(
		`INSERT INTO code_tries (client, wrong, last_at, wait_until) VALUES (?, 1, ?, 0)
		ON CONFLICT (client) DO UPDATE SET wrong = wrong + 1, last_at = excluded.last_at RETURNING wrong`,
	).bind(client, now).first();
	if (wrong < FREE_TRIES) return;
	const wait = Math.min(30000 * 2 ** (wrong - FREE_TRIES), 60 * 60 * 1000);
	await db.prepare('UPDATE code_tries SET wait_until = ? WHERE client = ?').bind(now + wait, client).run();
}

const tokenIn = request => (request.headers.get('Cookie') ?? '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

/* Who is asking: { token, role, me }, or null before a code is accepted */
export async function signedIn(db, request) {
	const raw = tokenIn(request);
	if (!raw) return null;
	const token = await hash(raw);
	const row = await db.prepare(
		`SELECT s.role, m.id, m.name, m.organiser FROM sign_ins s
		LEFT JOIN members m ON m.id = s.member_id AND m.removed = 0 WHERE s.token = ?`,
	).bind(token).first();
	if (!row) return null;
	const who = { token, role: row.role, me: row.id ? { id: row.id, name: row.name } : null };
	// Someone who is no longer an organiser drops back to the member view
	if (who.role === 'organiser' && who.me && !row.organiser) {
		await db.prepare("UPDATE sign_ins SET role = 'member' WHERE token = ?").bind(token).run();
		who.role = 'member';
	}
	return who;
}

const noOrganiser = 'NOT EXISTS (SELECT 1 FROM members WHERE organiser = 1 AND removed = 0)';

/* What the page needs to show the join screen or the signed-in view */
export async function state(db, env, who) {
	const base = { test: env.APP_ENV !== 'live', role: who?.role ?? '', me: who?.me ?? null };
	if (!who) return base;
	const { results } = await db.prepare(
		`SELECT id, name FROM members WHERE removed = 0 ${who.role === 'organiser' ? 'AND organiser = 1' : ''}`,
	).all();
	return { ...base, names: results, first: who.role === 'organiser' && !results.length };
}

/* Check a code and start a sign-in. Returns the cookie to set. */
export async function enterCode(db, env, request, { code }, now = Date.now()) {
	const client = await hash(request.headers.get('CF-Connecting-IP') ?? 'local');
	await checkTries(db, client, now);
	const set = await codes(db, env);
	const role = typeof code !== 'string' ? '' : sameCode(code, set.organiser) ? 'organiser' : sameCode(code, set.member) ? 'member' : '';
	if (!role) {
		await countWrong(db, client, now);
		throw new Oops(403, 'That code does not match');
	}
	const raw = crypto.randomUUID() + crypto.randomUUID(), token = await hash(raw), old = tokenIn(request);
	await db.batch([
		db.prepare('DELETE FROM code_tries WHERE client = ?').bind(client),
		db.prepare('DELETE FROM sign_ins WHERE token = ?').bind(old ? await hash(old) : ''),
		db.prepare('INSERT INTO sign_ins (token, role) VALUES (?, ?)').bind(token, role),
	]);
	return { who: { token, role, me: null }, cookie: `${COOKIE}=${raw}; Path=/; Max-Age=${YEAR}; Secure; HttpOnly; SameSite=Lax` };
}

export const cleanName = name => {
	const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
	if (!n) throw new Oops(400, 'Add a name');
	if (n.length > 24) throw new Oops(400, 'Use 24 characters or fewer');
	return n;
};

/* Pick a name from the list by id, or add one by name */
export async function pickName(db, who, { id, name }) {
	if (!who) throw new Oops(401, 'Enter the code first');
	let me;
	if (id) {
		me = await db.prepare('SELECT id, name, organiser FROM members WHERE id = ? AND removed = 0').bind(String(id)).first();
		if (!me) throw new Oops(404, 'That name is no longer listed');
		if (who.role === 'organiser' && !me.organiser) throw new Oops(403, 'Only organisers can use this code');
	} else if (who.role === 'organiser') me = await firstOrganiser(db, cleanName(name));
	else me = await addMember(db, cleanName(name));
	await db.prepare('UPDATE sign_ins SET member_id = ? WHERE token = ?').bind(me.id, who.token).run();
	return { ...who, me: { id: me.id, name: me.name } };
}

async function addMember(db, name) {
	const id = crypto.randomUUID();
	const { meta } = await db.prepare('INSERT OR IGNORE INTO members (id, name) VALUES (?, ?)').bind(id, name).run();
	if (!meta.changes) throw new Oops(409, 'That name is already listed');
	return { id, name };
}

/* The check for existing organisers is part of each write, so two people can't both be first */
async function firstOrganiser(db, name) {
	const [updated, added] = await db.batch([
		db.prepare(`UPDATE members SET organiser = 1 WHERE name = ? COLLATE NOCASE AND removed = 0 AND ${noOrganiser}`).bind(name),
		db.prepare(`INSERT INTO members (id, name, organiser) SELECT ?, ?, 1 WHERE ${noOrganiser}`).bind(crypto.randomUUID(), name),
	]);
	if (!updated.meta.changes && !added.meta.changes) throw new Oops(403, 'Only organisers can use this code');
	return db.prepare('SELECT id, name FROM members WHERE name = ? COLLATE NOCASE AND removed = 0').bind(name).first();
}
