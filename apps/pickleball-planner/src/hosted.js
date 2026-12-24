import { Oops } from './http.js';
import { called, ordered } from '../public/players.js';
import { LEVELS, MODES, addCourts, addPlayers, empty } from '../public/rounds.js';
import { sessions } from './sessions.js';
import { now } from '../public/dates.js';

const LARGEST = 500000;

/* Every hosted session, without its rounds. An ad hoc one has no session. */
export async function hosted(db) {
	const { results } = await db.prepare(
		'SELECT h.id, h.session_id AS session, h.starts_at AS start, h.rounds, m.name AS host FROM hosted h JOIN members m ON m.id = h.host_id ORDER BY h.starts_at',
	).all();
	return results;
}

const phone = device => {
	if (typeof device !== 'string' || device.length < 16 || device.length > 64) throw new Oops(400, 'Something went wrong');
	return device;
};

/* Start hosting a planner session, or an ad hoc one. Returns its id. If someone has already started it, that's the one. */
export async function startHosting(db, who, { session, device }) {
	const s = session ? (await sessions(db)).find(x => x.id === session && !x.cancelled) : null;
	if (session && !s) throw new Oops(404, 'That session is no longer listed');
	const levels = new Map((await db.prepare('SELECT id, level FROM members').all()).results.map(m => [m.id, m.level]));
	const people = s ? ordered(s.players).map(p => ({ name: called(p, s), ...(!p.guest && { member: p.id, level: levels.get(p.id) }) })) : [];
	const state = addCourts(addPlayers(empty(), people), s ? s.courts : 1);
	await db.prepare('INSERT OR IGNORE INTO hosted (id, session_id, starts_at, host_id, device, state) VALUES (?, ?, ?, ?, ?, ?)')
		.bind(crypto.randomUUID(), s?.id ?? null, s?.start ?? now(), who.me.id, phone(device), JSON.stringify(state)).run();
	return (await db.prepare('SELECT id FROM hosted WHERE session_id IS ?1 AND (?1 IS NOT NULL OR device = ?2) ORDER BY rowid DESC').bind(s?.id ?? null, device).first()).id;
}

const find = async (db, id) => {
	const row = await db.prepare('SELECT h.*, m.name AS host FROM hosted h JOIN members m ON m.id = h.host_id WHERE h.id = ?').bind(String(id)).first();
	if (!row) throw new Oops(404, 'That session is no longer listed');
	return row;
};

/* What everyone but the host gets: this round and the last one, without skill levels */
function viewed({ players, courts, rounds, firstNames, timer }) {
	return { players: players.map(({ level, credit, ...p }) => p), courts, rounds: rounds.slice(-2), firstNames, timer };
}

/* The latest of a hosted session. The hosting phone gets everything. version is the one the page already has. */
export async function look(db, who, { id, version, device }) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	const row = await find(db, id), mine = who.role === 'organiser' && row.device === device;
	const about = { id: row.id, version: row.version, host: row.host, mine };
	if (+version === row.version) return about;
	const state = JSON.parse(row.state);
	return { ...about, total: state.rounds.length, state: mine ? state : viewed(state) };
}

/* Check the parts every other phone relies on */
function check(state) {
	const text = (v, max) => typeof v === 'string' && v.length <= max, ids = list => Array.isArray(list) && list.every(v => text(v, 12));
	const ok = state && [state.players, state.courts, state.rounds].every(Array.isArray) && Object.hasOwn(MODES, state.mode)
		&& state.players.length <= 500 && state.courts.length <= 200 && state.rounds.length <= 200
		&& state.players.every(p => text(p?.id, 12) && text(p.name, 40) && (p.level == null || LEVELS.includes(p.level)))
		&& state.courts.every(c => text(c?.id, 12) && Number.isInteger(c.number) && (c.name === undefined || text(c.name, 24)))
		&& state.rounds.every(r => ids(r?.resting) && Array.isArray(r.matches) && r.matches.every(m => text(m?.court, 12) && ids(m.a) && ids(m.b)
			&& Array.isArray(m.games) && m.games.every(g => ids(g?.a) && ids(g.b) && Array.isArray(g.score) && g.score.length === 2 && g.score.every(Number.isInteger))))
		&& [state.timer?.minutes, state.timer?.left, state.timer?.ends].every(Number.isFinite);
	const json = ok && JSON.stringify(state);
	if (!json || json.length > LARGEST) throw new Oops(400, "That can't be saved");
	return json;
}

/* Save the hosting phone's copy. taken means another organiser has taken over. */
export async function saveHosted(db, who, { id, device, state }) {
	const json = check(state), levels = JSON.stringify(state.players.filter(p => p.member && p.level).map(p => ({ id: String(p.member), level: p.level })));
	const [{ meta }] = await db.batch([
		db.prepare('UPDATE hosted SET state = ?, rounds = ?, version = version + 1, host_id = ? WHERE id = ? AND device = ?')
			.bind(json, state.rounds.length, who.me.id, String(id), phone(device)),
		// Members keep their level for next time
		db.prepare(`UPDATE members SET level = (SELECT json_extract(value, '$.level') FROM json_each(?1) WHERE json_extract(value, '$.id') = members.id)
			WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?1)) AND EXISTS (SELECT 1 FROM hosted WHERE id = ?2 AND device = ?3)`)
			.bind(levels, String(id), device),
	]);
	if (meta.changes) return { saved: true };
	return { taken: (await find(db, id)).host };
}

/* Host from this phone instead */
export async function takeOver(db, who, { id, device }) {
	await db.prepare('UPDATE hosted SET device = ?, host_id = ?, version = version + 1 WHERE id = ?').bind(phone(device), who.me.id, String(id)).run();
	return look(db, who, { id, device });
}

export async function deleteHosted(db, { id }) {
	const { meta } = await db.prepare('DELETE FROM hosted WHERE id = ?').bind(String(id)).run();
	if (!meta.changes) throw new Oops(404, 'That session is no longer listed');
}
