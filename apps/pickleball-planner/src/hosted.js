import { Oops } from './http.js';
import { called, ordered } from '../public/players.js';
import { BY, LEVELS, MODES, addCourts, addPlayers, addScores, cloneSession, empty, linkPlayers, playing, saveGame, spotOf } from '../public/rounds.js';
import { MOST_GAMES, sameGame } from '../public/scores.js';
import { FROM, from } from './kept.js';
import { members } from './group.js';
import { sessions } from './sessions.js';
import { now, today } from '../public/dates.js';
import { together } from './together.js';

const LARGEST = 500000;

/* Every hosted session in the group, without its rounds. An ad hoc one has no session. played is whether me had a round in it,
   as a member or under their name. spot is where me is in the current round, for today's sessions.
   kept leaves out the ones the page has. */
export async function hosted(db, who, kept) {
	const { me, group } = who;
	const { results } = await db.prepare(
		`SELECT h.id, h.session_id AS session, h.starts_at AS start, h.rounds, m.name AS host, h.state ->> '$.ended' AS ended,
			EXISTS (SELECT 1 FROM json_each(h.state, '$.players') p
				WHERE (p.value ->> '$.member' = ?1 OR (p.value ->> '$.member' IS NULL AND lower(p.value ->> '$.name') = lower(?2)))
				AND instr(h.state -> '$.rounds', '"' || (p.value ->> '$.id') || '"')) AS played,
			CASE WHEN substr(h.starts_at, 1, 10) = ?3 THEN h.state END AS state
		FROM hosted h JOIN members m ON m.id = h.host_id WHERE h.group_id = ?4 AND h.starts_at >= ${FROM} ORDER BY h.starts_at`,
	).bind(me.id, me.name, today(), group, ...from(who, kept)).all();
	return results.map(({ state, ended, ...h }) => ({ ...h, ended: !!ended, spot: state ? spotOf(JSON.parse(state), me.id) : null }));
}

const phone = device => {
	if (typeof device !== 'string' || device.length < 16 || device.length > 64) throw new Oops(400, 'Something went wrong');
	return device;
};

/* Start hosting a planner session, or an ad hoc one. from is a hosted session to clone as a new ad hoc one.
   Returns its id. If someone has already started it, that's the one. */
export async function startHosting(db, who, { session, from, device }) {
	if (session && from) throw new Oops(400, 'Something went wrong');
	const s = session ? (await sessions(db, who)).find(x => x.id === session && !x.cancelled) : null;
	if (session && !s) throw new Oops(404, 'That session is no longer listed');
	const old = from ? JSON.parse((await find(db, who, from)).state) : null;
	const group = new Map((await members(db, who)).map(({ id, ...m }) => [id, m]));
	const people = s ? ordered(s.players).map(p => ({ ...(!p.guest && { ...group.get(p.id), member: p.id }), name: called(p, s) })) : [];
	const state = old ? cloneSession(old, group) : addCourts(addPlayers(empty(), people), s ? s.courts : 1);
	await db.prepare('INSERT OR IGNORE INTO hosted (id, session_id, starts_at, host_id, device, state, group_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
		.bind(crypto.randomUUID(), s?.id ?? null, s?.start ?? now(), who.me.id, phone(device), JSON.stringify(state), who.group).run();
	return (await db.prepare('SELECT id FROM hosted WHERE session_id IS ?1 AND (?1 IS NOT NULL OR device = ?2) AND group_id = ?3 ORDER BY rowid DESC').bind(s?.id ?? null, device, who.group).first()).id;
}

const find = async (db, who, id) => {
	const row = await db.prepare('SELECT h.*, m.name AS host FROM hosted h JOIN members m ON m.id = h.host_id WHERE h.id = ? AND h.group_id = ?').bind(String(id), who.group).first();
	if (!row) throw new Oops(404, 'That session is no longer listed');
	return row;
};

/* What everyone but the host gets: every round and which one the host has on, without skill levels or ranks */
function viewed({ players, courts, rounds, firstNames, timer, target, winBy, on, ended }) {
	return { players: players.map(({ level, rank, credit, ...p }) => p), courts, rounds, firstNames, timer, target, winBy, on, ended };
}

/* Scores that players sent and the hosting phone doesn't have yet, oldest first */
const waiting = async (db, id) => (await db.prepare('SELECT id, round, court, game, result FROM hosted_scores WHERE hosted_id = ? ORDER BY rowid').bind(id).all()).results
	.map(({ result, ...s }) => ({ ...s, ...JSON.parse(result) }));

/* The latest of a hosted session. The hosting phone gets everything. version is the one the page already has. */
export async function look(db, who, { id, version, device }) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	const read = together(db), [row, scores] = await Promise.all([find(read, who, id), waiting(read, String(id))]);
	const mine = who.role === 'organiser' && row.device === device;
	const about = { id: row.id, version: row.version, host: row.host, mine };
	if (+version === row.version) return about;
	const state = JSON.parse(row.state);
	return { ...about, total: state.rounds.length, state: mine ? state : viewed(addScores(state, scores)) };
}

/* Check the parts every other phone relies on */
function check(state) {
	const text = (v, max) => typeof v === 'string' && v.length <= max, ids = list => Array.isArray(list) && list.every(v => text(v, 12));
	const ok = state && [state.players, state.courts, state.rounds].every(Array.isArray) && Object.hasOwn(MODES, state.mode) && Object.hasOwn(BY, state.by ?? 'levels') && [undefined, true].includes(state.ended)
		&& state.players.length <= 500 && state.courts.length <= 200 && state.rounds.length <= 200
		&& state.players.every(p => text(p?.id, 12) && text(p.name, 40) && (p.level == null || LEVELS.includes(p.level)) && (p.rank == null || Number.isFinite(p.rank)) && [undefined, true].includes(p.join))
		&& state.courts.every(c => text(c?.id, 12) && Number.isInteger(c.number) && (c.name === undefined || text(c.name, 24)))
		&& state.rounds.every(r => ids(r?.resting) && Array.isArray(r.matches) && r.matches.every(m => text(m?.court, 12) && ids(m.a) && ids(m.b)
			&& Array.isArray(m.games) && m.games.every(g => ids(g?.a) && ids(g.b) && Array.isArray(g.score) && g.score.length === 2 && g.score.every(Number.isInteger))))
		&& [state.timer?.minutes, state.timer?.left, state.timer?.ends].every(Number.isFinite);
	const json = ok && JSON.stringify(state);
	if (!json || json.length > LARGEST) throw new Oops(400, "That can't be saved");
	return json;
}

/* The members whose rank has changed since the last save, as { id, rank }. The rest are left alone, since they may have
   been ranked in another session since. */
function newRanks(old, state) {
	const before = new Map(old.players.filter(p => p.member).map(p => [p.member, p.rank]));
	return state.players.filter(p => p.member && (p.rank ?? null) !== (before.get(p.member) ?? null)).map(p => ({ id: String(p.member), rank: p.rank ?? null }));
}

/* Add the new names in a session to the group. Returns them as { id, name, member }. A name that is in the group already is
   that member, so saving again adds nobody twice. There is no member if they are in the session under another name. */
async function join(db, who, players) {
	const fresh = players.filter(p => p.join && !p.member), taken = new Set(players.map(p => p.member));
	if (!fresh.length) return [];
	const names = JSON.stringify(fresh.map(p => ({ id: crypto.randomUUID(), name: p.name })));
	await db.prepare("INSERT OR IGNORE INTO members (id, name, group_id) SELECT value ->> '$.id', value ->> '$.name', ?2 FROM json_each(?1)").bind(names, who.group).run();
	const { results } = await db.prepare("SELECT id, name FROM members WHERE group_id = ?2 AND removed = 0 AND name COLLATE NOCASE IN (SELECT value ->> '$.name' FROM json_each(?1))").bind(names, who.group).all();
	return fresh.map(({ id, name }) => {
		const member = results.find(m => m.name.toLowerCase() === name.toLowerCase())?.id;
		if (!member || taken.has(member)) return { id, name };
		taken.add(member);
		return { id, name, member };
	});
}

/* Save the hosting phone's copy. joined has the new names that are now in the group.
   got has the ids of players' scores it has taken in. taken means another organiser has taken over. */
export async function saveHosted(db, who, { id, device, state: sent, got = [] }) {
	check(sent);
	const old = await db.prepare('SELECT state, device FROM hosted WHERE id = ? AND group_id = ?').bind(String(id), who.group).first();
	if (!old) throw new Oops(404, 'That session is no longer listed');
	if (old.device !== phone(device)) return { taken: (await find(db, who, id)).host };
	const joined = await join(db, who, sent.players), state = linkPlayers(sent, joined), json = check(state);
	const levels = JSON.stringify(state.players.filter(p => p.member && p.level).map(p => ({ id: String(p.member), level: p.level })));
	const ranks = JSON.stringify(newRanks(JSON.parse(old.state), state));
	const [{ meta }] = await db.batch([
		db.prepare('UPDATE hosted SET state = ?, rounds = ?, version = version + 1, host_id = ? WHERE id = ? AND device = ? AND group_id = ?')
			.bind(json, state.rounds.length, who.me.id, String(id), phone(device), who.group),
		// Members keep their level for next time
		db.prepare(`UPDATE members SET level = (SELECT json_extract(value, '$.level') FROM json_each(?1) WHERE json_extract(value, '$.id') = members.id)
			WHERE group_id = ?4 AND id IN (SELECT json_extract(value, '$.id') FROM json_each(?1)) AND EXISTS (SELECT 1 FROM hosted WHERE id = ?2 AND device = ?3)`)
			.bind(levels, String(id), device, who.group),
		db.prepare(`UPDATE members SET rank = (SELECT json_extract(value, '$.rank') FROM json_each(?1) WHERE json_extract(value, '$.id') = members.id)
			WHERE group_id = ?4 AND id IN (SELECT json_extract(value, '$.id') FROM json_each(?1)) AND EXISTS (SELECT 1 FROM hosted WHERE id = ?2 AND device = ?3)`)
			.bind(ranks, String(id), device, who.group),
		db.prepare(`DELETE FROM hosted_scores WHERE hosted_id = ?1 AND id IN (SELECT value FROM json_each(?2))
			AND EXISTS (SELECT 1 FROM hosted WHERE id = ?1 AND device = ?3)`).bind(String(id), JSON.stringify(got), device),
	]);
	if (meta.changes) return { saved: true, ...(joined.length && { joined }) };
	return { taken: (await find(db, who, id)).host };
}

/* For the hosting phone: whether it's still hosting, and the scores that players have sent */
export async function newScores(db, who, { id, device }) {
	const row = await find(db, who, id), mine = row.device === device;
	return { host: row.host, mine, scores: mine ? await waiting(db, row.id) : [] };
}

/* Add, change or clear the score of a game the player was in. was is the game as they saw it, for a change. An empty score clears it. */
export async function sendScore(db, who, body) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	// Someone else may save at the same moment, so check again against what they saved
	for (let tries = 0; tries < 5; tries++) if (await trySend(db, who, body)) return { saved: true };
	throw new Oops(503, "That didn't save. Try again");
}
async function trySend(db, who, { id, round, court, game, a, b, score, was }) {
	const row = await find(db, who, id), state = addScores(JSON.parse(row.state), await waiting(db, row.id));
	const m = Number.isInteger(round) && state.rounds[round]?.matches.find(x => x.court === court);
	if (!m) throw new Oops(409, 'That round has changed');
	const me = state.players.find(p => p.member === who.me.id);
	if (!me || !playing(m).includes(me.id)) throw new Oops(403, "You weren't in that game");
	const now = m.games[game], next = { a, b, score }, clear = !!was && Array.isArray(score) && !score.length;
	if (clear ? !now : now && sameGame(now, next)) return true;
	if (was ? !now || !sameGame(now, was) : game !== m.games.length) throw new Oops(409, was ? 'Someone else changed that score' : 'That game already has a score');
	if (!clear && (game >= MOST_GAMES || ![a, b, score].every(Array.isArray) || saveGame(state, round, court, game, next) === state)) throw new Oops(400, "That can't be saved");
	const key = crypto.randomUUID();
	const [{ meta }] = await db.batch([
		db.prepare(`INSERT INTO hosted_scores (id, hosted_id, round, court, game, result)
			SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM hosted WHERE id = ?2 AND version = ?7)`)
			.bind(key, row.id, round, court, game, JSON.stringify({ ...(clear ? { a: [], b: [], score: [] } : next), was: now }), row.version),
		db.prepare('UPDATE hosted SET version = version + 1 WHERE id = ?1 AND EXISTS (SELECT 1 FROM hosted_scores WHERE id = ?2)').bind(row.id, key),
	]);
	return meta.changes > 0;
}

/* Host from this phone instead */
export async function takeOver(db, who, { id, device }) {
	await db.prepare('UPDATE hosted SET device = ?, host_id = ?, version = version + 1 WHERE id = ? AND group_id = ?').bind(phone(device), who.me.id, String(id), who.group).run();
	return look(db, who, { id, device });
}

export async function deleteHosted(db, who, { id }) {
	const { meta } = await db.prepare('DELETE FROM hosted WHERE id = ? AND group_id = ?').bind(String(id), who.group).run();
	if (!meta.changes) throw new Oops(404, 'That session is no longer listed');
}
