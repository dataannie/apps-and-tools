import { arrange, choosePlayers, courtsToFill, pairKey, seats, seeded } from './draw.js';
import { TARGETS, isGame, isTarget, lineUps, sameGame } from './scores.js';

/* A hosted session, as one plain object:
   players  { id, name, member, join, level, rank, out, gone, credit }. A lower rank is stronger, and only the order matters. out means sitting out, and gone means removed after playing.
            join is true for a new name until the server adds it to the group and gives it a member.
   courts   { id, number, name, singles, off, gone }
   rounds   { matches: [{ court, a, b, games }], resting }, oldest first
   mode     'off', 'teams' or 'similar', for even matching
   by       'levels' or 'ranking', which even matching goes by. Older sessions don't have it, and use levels.
   on       the index of the earlier round everyone is looking at. Without it, that's the latest.
   ended    true once the host has ended the session. Its rounds stay, and scores can still change.
   held     { round, timer } the last round's timer as it was when the latest was drawn, or the latest's while back on the last
   Games, rests and pairings are always counted from the rounds, so an edit to any round counts.
   The functions below that change a session return a new one, or the same one if the change isn't allowed. */
export const MODES = { off: 'Off', teams: 'Even teams', similar: 'Similar skill' };
export const BY = { levels: 'Levels', ranking: 'Ranking' };
export const LEVELS = [1, 2, 3];
export const MINUTES = 12;
const timer = minutes => ({ minutes, left: minutes * 60000, ends: 0 });

export const empty = () => ({ players: [], courts: [], rounds: [], mode: 'off', by: 'levels', target: TARGETS[0], winBy: 0, firstNames: true, timer: timer(MINUTES), next: 1 });

/* Run a change on a copy. The change returns false to leave the session as it was. */
const change = run => (s, ...args) => {
	const copy = structuredClone(s);
	return run(copy, ...args) === false ? s : copy;
};

export const playing = m => [...m.a, ...m.b];
const onCourt = (round, id) => round.matches.some(m => playing(m).includes(id));
const took = (round, id) => onCourt(round, id) || round.resting.includes(id);
export const listed = s => s.players.filter(p => !p.gone);
export const active = s => s.players.filter(p => !p.gone && !p.out);
export const openCourts = s => s.courts.filter(c => !c.gone && !c.off);
export const player = (s, id) => s.players.find(p => p.id === id);
export const scored = round => round.matches.some(m => m.games.length);
export const played = (s, id) => s.rounds.filter(r => onCourt(r, id)).length;
export const rests = (s, id) => s.rounds.filter(r => r.resting.includes(id)).length;

/* Games for deciding who plays next. credit puts someone who missed rounds level with the group. */
const games = (s, p) => played(s, p.id) + (p.credit ?? 0);
const least = (s, people) => Math.min(...people.map(p => games(s, p)));
/* The group is whoever was in the last round, even if they're sitting out now */
function catchUp(s, p) {
	p.credit = Math.max(p.credit ?? 0, least(s, s.players.filter(q => took(s.rounds.at(-1), q.id))) - played(s, p.id));
}
/* Someone in the last round, playing or resting, hasn't missed anything */
const arrive = (s, p) => s.rounds.length && !took(s.rounds.at(-1), p.id) && catchUp(s, p);

/* ---------- players ---------- */
export const tidyName = name => String(name).trim().replace(/\s+/g, ' ').slice(0, 24);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const nameTaken = (s, name, except) => listed(s).some(p => p.id !== except && same(p.name, name));

/* Numbered players and guests, who don't join the group */
export const UNNAMED = /^P\d+$|'s guest( \d+)?$/i;
/* Add people, as { name, member, join, level, rank }. Names already listed are skipped. Someone who was removed gets their games back. */
export const addPlayers = change((s, people) => {
	for (const { name: raw, member, join, level, rank } of people) {
		const name = tidyName(raw);
		if (!name || nameTaken(s, name) || (member && listed(s).some(p => p.member === member))) continue;
		let p = s.players.find(q => q.gone && (member ? q.member === member : !q.member && same(q.name, name)));
		if (p) Object.assign(p, { name, gone: false, out: false });
		else {
			p = { id: `p${s.next++}`, name };
			if (member) p.member = member;
			s.players.push(p);
		}
		if (join && !p.member) p.join = true;
		if (LEVELS.includes(level)) p.level = level;
		if (rank != null) p.rank ??= rank;
		arrive(s, p);
	}
});
/* Names for numbered players, carrying on from the highest one */
export function numbered(s, count) {
	const from = Math.max(0, ...listed(s).map(p => +(/^P(\d+)$/i.exec(p.name)?.[1] ?? 0)));
	return Array.from({ length: count }, (_, i) => ({ name: `P${from + i + 1}` }));
}
/* Rename a player. who is the person with that name, as addPlayers takes them, for a player who isn't in the group yet. */
export const renamePlayer = change((s, id, raw, who = {}) => {
	const name = tidyName(raw), p = player(s, id);
	if (!name || nameTaken(s, name, id)) return false;
	p.name = name;
	if (p.member) return;
	delete p.join;
	if (who.join) p.join = true;
	else if (who.member && !s.players.some(q => q.member === who.member)) {
		p.member = who.member;
		p.level ??= who.level ?? undefined;
		p.rank ??= who.rank ?? undefined;
	}
});
/* Link new names to the members the server made for them, as { id, name, member }. One that was renamed since still has to join. */
export const linkPlayers = change((s, joined) => {
	for (const { id, name, member } of joined) {
		const p = player(s, id);
		if (!p?.join || p.name !== name) continue;
		delete p.join;
		if (member) p.member = member;
	}
});
export const setLevel = change((s, id, level) => { player(s, id).level = level; });
export const setMode = change((s, mode) => { s.mode = mode; });
export const setBy = change((s, by) => { s.by = by; });
export const setFirstNames = change((s, on) => { s.firstNames = on; });
export const sitOut = change((s, id, out) => {
	const p = player(s, id);
	if (!!p.out === out) return false;
	p.out = out;
	if (!out) arrive(s, p);
});
export const sitAllOut = (s, out) => listed(s).reduce((now, p) => sitOut(now, p.id, out), s);
export const isBusy = (s, id) => !!s.rounds.length && onCourt(s.rounds.at(-1), id);
export const removePlayer = change((s, id) => {
	if (isBusy(s, id)) return false;
	if (s.rounds.some(r => took(r, id))) player(s, id).gone = true;
	else s.players = s.players.filter(p => p.id !== id);
});
/* Players on a court stay */
export const removePlayers = s => listed(s).reduce((left, p) => removePlayer(left, p.id), s);
/* Everyone listed, A-Z */
export const sorted = s => listed(s).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

/* ---------- ranking ---------- */
const byRank = (a, b) => a.rank - b.rank || a.name.localeCompare(b.name, undefined, { numeric: true });
/* Everyone listed with a rank, strongest first */
export const ranking = s => listed(s).filter(p => p.rank != null).sort(byRank);
/* Two ranks closer than this count as a tie */
const NEAR = 1e-6;
/* Spread out any ranks that tie, and leave the others as they are, so that people who aren't here keep their place among them */
function spread(order) {
	for (let i = 1; i < order.length; i++) {
		const from = order[i - 1].rank;
		if (order[i].rank - from > NEAR) continue;
		let end = i + 1;
		while (end < order.length && order[end].rank - from <= NEAR * (end - i + 2)) end++;
		const steps = end - i + 1, to = order[end]?.rank ?? from + steps;
		for (let j = i; j < end; j++) order[j].rank = from + ((to - from) * (j - i + 1)) / steps;
	}
}
/* Put a player in a place, from 1. A place past the end is the last one, and no place takes their rank away. */
export const setPlace = change((s, id, place) => {
	const p = player(s, id), order = ranking(s).filter(q => q !== p);
	if (!place) return p.rank != null && void delete p.rank;
	const at = Math.min(place - 1, order.length);
	if (p.rank != null && ranking(s).indexOf(p) === at) return false;
	const above = order[at - 1]?.rank, below = order[at]?.rank;
	p.rank = above == null ? (below ?? 2) - 1 : below == null ? above + 1 : (above + below) / 2;
	order.splice(at, 0, p);
	spread(order);
});
/* Rank everyone who isn't yet, after those who are. The highest level goes first, then A-Z. */
export const rankRest = s => sorted(s).filter(p => p.rank == null).sort((a, b) => (b.level ?? 2) - (a.level ?? 2)).reduce((now, p) => setPlace(now, p.id, Infinity), s);
/* How strong everyone playing is, from 1 to 3. Ranks are spread evenly over that, and someone without one is in the middle. */
function strengths(s) {
	if (s.by !== 'ranking') return new Map(active(s).map(p => [p.id, p.level ?? 2]));
	const order = ranking(s).filter(p => !p.out), last = order.length - 1;
	return new Map(active(s).map(p => [p.id, p.rank == null || !last ? 2 : 3 - (2 * order.indexOf(p)) / last]));
}

/* ---------- courts ---------- */
/* A name of its own stands alone, such as Centre court, and a short one is like a number, such as Court 7B */
export const courtName = c => (c.name?.length > 3 ? c.name : `Court ${c.name || c.number}`);
export const addCourts = change((s, count) => {
	for (let n = 1; count > 0; n++) {
		if (s.courts.some(c => !c.gone && c.number === n)) continue;
		s.courts.push({ id: `c${s.next++}`, number: n });
		count--;
	}
});
/* A whole number renumbers a court, and anything else names it */
export const renameCourt = change((s, id, raw) => {
	const name = tidyName(raw), court = s.courts.find(c => c.id === id), others = s.courts.filter(c => !c.gone && c.id !== id);
	if (!name || others.some(c => same(String(c.name || c.number), name))) return false;
	if (!/^[1-9]\d{0,2}$/.test(name)) return void (court.name = name);
	if (others.some(c => c.number === +name)) return false;
	court.number = +name;
	delete court.name;
});
export const setCourt = change((s, id, what) => { Object.assign(s.courts.find(c => c.id === id), what); });
export const setSingles = change((s, singles) => { for (const c of s.courts) c.singles = singles; });
/* A game cut short doesn't count, so its players go back to resting. One with a score stays. */
export const removeCourt = change((s, id) => {
	const round = s.rounds.at(-1), cut = round?.matches.find(m => m.court === id && !m.games.length);
	if (cut) {
		round.matches = round.matches.filter(m => m !== cut);
		round.resting.push(...playing(cut));
	}
	if (s.rounds.some(r => r.matches.some(m => m.court === id))) s.courts.find(c => c.id === id).gone = true;
	else s.courts = s.courts.filter(c => c.id !== id);
});

export const removeCourts = s => s.courts.filter(c => !c.gone).reduce((left, c) => removeCourt(left, c.id), s);

/* ---------- rounds ---------- */
/* The line-ups played on a court. Without a score, that's the pairs as drawn. */
const lineUpsPlayed = m => (m.games.length ? m.games : [m]);

/* How often each pair has been partners, been opponents and shared a court. Each counts once a round. */
export function pairings(rounds) {
	const partners = new Map(), opponents = new Map(), met = new Map();
	const add = (map, keys) => { for (const key of new Set(keys)) map.set(key, (map.get(key) ?? 0) + 1); };
	for (const m of rounds.flatMap(r => r.matches)) {
		const games = lineUpsPlayed(m), all = playing(m);
		add(partners, games.flatMap(g => [g.a, g.b]).filter(t => t.length === 2).map(t => pairKey(...t)));
		add(opponents, games.flatMap(g => g.a.flatMap(x => g.b.map(y => pairKey(x, y)))));
		add(met, all.flatMap((x, i) => all.slice(i + 1).map(y => pairKey(x, y))));
	}
	return { partners, opponents, met };
}

/* What stops the next round being drawn, or '' */
export function blocked(s) {
	const courts = openCourts(s);
	if (!courts.length) return 'Add a court first';
	const need = Math.min(...courts.map(seats));
	return active(s).length < need ? `Add at least ${need} players` : '';
}

/* Rounds in a row someone has rested. Anyone who has just arrived is due a game. */
const waited = (s, id) => (s.rounds.length && !took(s.rounds.at(-1), id) ? Infinity : s.rounds.length - 1 - s.rounds.findLastIndex(r => !r.resting.includes(id)));
/* The share of someone's games that were singles */
const singlesShare = (s, id) => s.rounds.filter(r => r.matches.some(m => m.a.length === 1 && playing(m).includes(id))).length / Math.max(1, played(s, id));

const drawRound = (s, seed) => {
	if (blocked(s)) return false;
	const rng = seeded(seed), last = s.rounds.length;
	const people = active(s).map(p => ({ id: p.id, games: games(s, p), waited: waited(s, p.id) }));
	const courts = courtsToFill(openCourts(s), people.length), sizes = courts.map(seats);
	const chosen = choosePlayers(people, sizes.reduce((a, b) => a + b, 0), rng).map(p => p.id);
	const history = { ...pairings(s.rounds), recent: new Set(last ? pairings(s.rounds.slice(-1)).met.keys() : []), singles: new Map(chosen.map(id => [id, singlesShare(s, id)])) };
	const strength = strengths(s);
	const order = arrange(chosen, sizes, history, rng, { mode: s.mode, level: id => strength.get(id) });
	const matches = courts.map((c, i) => {
		const ids = order.splice(0, sizes[i]), half = sizes[i] / 2;
		return { court: c.id, a: ids.slice(0, half), b: ids.slice(half), games: [] };
	});
	if (last) s.held = { round: last - 1, timer: s.timer };
	delete s.on;
	s.rounds.push({ matches, resting: people.map(p => p.id).filter(id => !chosen.includes(id)) });
	s.timer = timer(s.timer.minutes);
};
export const newRound = change(drawRound);

function dropRound(s, n) {
	const old = s.rounds[n], last = s.rounds.at(-1), group = s.players.filter(p => took(old, p.id) && took(last, p.id));
	const before = least(s, group);
	s.rounds.splice(n, 1);
	const fell = group.length ? before - least(s, group) : 0;
	// Anyone who came after it was level with a group that had played it
	const came = p => !took(old, p.id) && (!(p.out || p.gone) || s.rounds.slice(n).some(r => took(r, p.id)));
	for (const p of s.players) if (p.credit && came(p)) p.credit = Math.max(0, p.credit - fell);
}
/* Draw the last round again */
export const redrawRound = change((s, seed) => {
	if (!s.rounds.length || scored(s.rounds.at(-1))) return false;
	const { held } = s;
	dropRound(s, s.rounds.length - 1);
	if (drawRound(s, seed) === false) return false;
	if (held) s.held = held;
});
/* The index of the round everyone is looking at */
export const current = s => Math.min(s.on ?? Infinity, s.rounds.length - 1);
/* Whether someone had a round, as a member or under their name. The server works it out the same way in src/hosted.js. */
export const wasThere = (s, me) => s.players.some(p => (p.member ? p.member === me.id : same(p.name, me.name)) && s.rounds.some(r => took(r, p.id)));
/* Where a member is in the current round, as { round, court }, or { round, rest } if they're off court. Null if they aren't playing. */
export function spotOf(s, member) {
	const p = s.players.find(x => !x.gone && x.member === member), round = s.rounds[current(s)];
	if (!p || !round) return null;
	const m = round.matches.find(x => playing(x).includes(p.id));
	return { round: current(s) + 1, ...(m ? { court: courtName(s.courts.find(c => c.id === m.court) ?? { number: '?' }) } : { rest: p.out ? 'Sitting out' : 'Resting' }) };
}
/* Drawing a round resets the timer. Going back to the round before gives it its timer again, unless the new one has started,
   and going on to the latest resets it once more. */
function turnTo(s, n) {
	const last = s.rounds.length - 1, { held, timer: t } = s, fresh = !t.ends && t.left === t.minutes * 60000;
	if (held && (held.back ? n === last : n === held.round && fresh)) {
		s.held = { round: held.round, timer: t, back: !held.back };
		s.timer = held.back ? timer(t.minutes) : held.timer;
	}
	if (n === last) delete s.on;
	else s.on = n;
}
export const showRound = change((s, n) => {
	if (!s.rounds[n] || n === current(s)) return false;
	turnTo(s, n);
});
export const deleteRound = change((s, n) => {
	const last = s.rounds.length - 1, on = current(s);
	if (n === last && on === last && last) turnTo(s, last - 1);
	dropRound(s, n);
	delete s.held;
	delete s.on;
	if (on > n ? on - 1 < last - 1 : on < n && on < last - 1) s.on = on > n ? on - 1 : on;
});
export const clearRounds = change(s => {
	s.rounds = [];
	delete s.on;
	delete s.held;
	delete s.ended;
	s.players = listed(s);
	s.courts = s.courts.filter(c => !c.gone);
	for (const p of s.players) delete p.credit;
	s.timer = timer(s.timer.minutes);
});

/* A new session with the same players, courts and settings, and everyone and every court in. members has who is in the group now,
   as { name, level, rank } by id. Someone who has left it stays by name. */
export function cloneSession(s, members) {
	const { players, courts, ...rest } = clearRounds(s);
	const people = players.map(({ name, member, join, level, rank }) => (members.has(member) ? { ...members.get(member), member } : { name, join, level, rank }));
	return addPlayers({ ...rest, players: [], courts: courts.map(({ off, ...c }) => c) }, people);
}

/* Ending a session stops its timer, so it can't ring later */
export const endSession = change((s, now = Date.now()) => {
	if (s.ended) return false;
	s.ended = true;
	Object.assign(s.timer, { left: timeLeft(s.timer, now), ends: 0 });
});
export const resumeSession = change(s => {
	if (!s.ended) return false;
	delete s.ended;
});

/* Who is off court in a round. In the last round that includes anyone who has come since. */
export function bench(s, n) {
	const round = s.rounds[n], resting = round.resting.filter(id => !player(s, id)?.gone);
	const late = n === s.rounds.length - 1 ? active(s).map(p => p.id).filter(id => !took(round, id)) : [];
	return [...resting, ...late];
}

/* The court a player is on in a round, if it has a score. Its players stay put until the score is cleared. */
export const locked = (s, n, id) => s.rounds[n].matches.find(m => m.games.length && playing(m).includes(id));

export const swap = change((s, n, x, y) => {
	const round = s.rounds[n], off = bench(s, n), here = id => onCourt(round, id) || off.includes(id);
	if (x === y || !here(x) || !here(y) || locked(s, n, x) || locked(s, n, y)) return false;
	if (off.includes(x) && off.includes(y)) return false;
	for (const id of [x, y]) if (off.includes(id) && !round.resting.includes(id)) round.resting.push(id);
	const other = id => (id === x ? y : id === y ? x : id);
	for (const m of round.matches) {
		m.a = m.a.map(other);
		m.b = m.b.map(other);
	}
	round.resting = round.resting.map(other);
});
/* Pair up a doubles court's players the next of the three ways */
export const switchPartners = change((s, n, court) => {
	const m = s.rounds[n].matches.find(q => q.court === court), next = m && lineUps(m)[2];
	if (!next || m.games.length) return false;
	Object.assign(m, next);
});

/* ---------- scores ---------- */
/* Save game i of a court. Game 1's teams become the court's own. */
export const saveGame = change((s, n, court, i, game) => {
	const m = s.rounds[n].matches.find(q => q.court === court);
	if (!m || i > m.games.length || !isGame(game, m)) return false;
	m.games[i] = game;
	if (i === 0) Object.assign(m, { a: game.a, b: game.b });
});
/* Add scores that players sent, oldest first, as { round, court, game, a, b, score, was }. game is its place in the round, from 0.
   was is the game as the player saw it, for a changed score. It only counts if the game is still like that.
   A cleared score has was and an empty score, and the games after it move up, so the order they were sent in matters.
   A new score is left out if the game already has one, and so is any score for a court whose players have changed. */
export const addScores = (s, scores) => scores.reduce((now, { round, court, game, a, b, score, was }) => {
	const m = now.rounds[round]?.matches.find(q => q.court === court);
	if (!m || (was ? !sameGame(m.games[game], was) : game < m.games.length)) return now;
	if (was && !score.length) return clearGame(now, round, court, game);
	return saveGame(now, round, court, was ? game : m.games.length, { a, b, score });
}, s);
export const clearGame = change((s, n, court, i) => { s.rounds[n].matches.find(q => q.court === court).games.splice(i, 1); });
export const setTarget = change((s, target) => {
	if (!isTarget(target)) return false;
	Object.assign(s, { target, winBy: 0 });
});
export const setWinBy = change((s, by) => { s.winBy = by; });

/* ---------- timer ---------- */
/* left is the time on a stopped timer. ends is when a running one reaches zero. */
export const timeLeft = (t, now = Date.now()) => (t.ends ? Math.max(0, t.ends - now) : t.left);
export const startTimer = change((s, now = Date.now()) => {
	// A timer that has run out starts again from the full time
	s.timer.ends = now + ((s.timer.ends ? 0 : s.timer.left) || s.timer.minutes * 60000);
});
export const pauseTimer = change((s, now = Date.now()) => { Object.assign(s.timer, { left: timeLeft(s.timer, now), ends: 0 }); });
export const resetTimer = change(s => { s.timer = timer(s.timer.minutes); });
export const setMinutes = change((s, minutes) => {
	if (!(Number.isInteger(minutes) && minutes >= 1 && minutes <= 99)) return false;
	s.timer = timer(minutes);
});
export const showLeft = ms => {
	const seconds = Math.ceil(ms / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/* ---------- names ---------- */
/* What to call everyone in a round. With first names only, people who share one also get an initial,
   or their full name if that's the same too. */
export function shortNames(s) {
	const people = s.players, names = new Map(people.map(p => [p.id, p.name]));
	if (!s.firstNames) return names;
	const words = p => p.name.split(' '), first = p => words(p)[0].toLowerCase();
	const initial = p => (words(p).length > 1 ? `${words(p)[0]} ${words(p).at(-1)[0].toUpperCase()}.` : p.name);
	const count = (list, of) => list.reduce((m, p) => m.set(of(p), (m.get(of(p)) ?? 0) + 1), new Map());
	const firsts = count(people, first), initials = count(people, p => initial(p).toLowerCase());
	for (const p of people) {
		if (firsts.get(first(p)) === 1) names.set(p.id, words(p)[0]);
		else if (initials.get(initial(p).toLowerCase()) === 1) names.set(p.id, initial(p));
	}
	return names;
}
