import { Oops } from './http.js';
import { needOrganiser } from './group.js';
import { UNNAMED, addScores, pairings, played, rests } from '../public/rounds.js';
import { winner } from '../public/scores.js';

/* How strongly ratings are pulled towards 0, so one big win doesn't put someone on top */
const PULL = 4;

/* Points per game each player adds to their side, as in PickleMix. Every game says that side a's ratings less side b's
   come to about the winning margin, and the ratings that fit all the games best are the answer. That way, nobody is
   rated up or down for who they were drawn with. games are { a, b, margin }, with a and b as places in the list of
   ratings. This solves (XᵀX + PULL)r = Xᵀmargins by conjugate gradients. */
export function adjusted(games, count) {
	const dot = (x, y) => x.reduce((sum, v, i) => sum + v * y[i], 0);
	const spread = (margin, { a, b }, out) => {
		for (const i of a) out[i] += margin;
		for (const i of b) out[i] -= margin;
	};
	const apply = r => {
		const out = r.map(v => v * PULL);
		for (const g of games) spread(g.a.reduce((sum, i) => sum + r[i], 0) - g.b.reduce((sum, i) => sum + r[i], 0), g, out);
		return out;
	};
	let ratings = Array(count).fill(0), left = Array(count).fill(0);
	for (const g of games) spread(g.margin, g, left);
	let step = left, size = dot(left, left);
	for (let tries = 0; size > 1e-12 && tries < 2 * count; tries++) {
		const moved = apply(step), by = size / dot(step, moved);
		ratings = ratings.map((v, i) => v + by * step[i]);
		left = left.map((v, i) => v - by * moved[i]);
		const next = dot(left, left);
		step = left.map((v, i) => v + (next / size) * step[i]);
		size = next;
	}
	return ratings;
}

/* Who each player in a hosted session is, as { key, member, unnamed, name }, with the same key in every session. Someone
   who isn't linked to a member but has a member's name counts as that member, unless that member is in the session too.
   A numbered player or a guest is someone different each time. */
function identify(members) {
	const names = new Map(members.map(m => [m.id, m.name])), ids = new Map(members.filter(m => !m.removed).map(m => [m.name.toLowerCase(), m.id]));
	return (p, session, s) => {
		const unnamed = !p.member && UNNAMED.test(p.name), name = p.name.toLowerCase(), same = ids.get(name);
		const clash = !p.member && s.players.some(q => q.member && q.member === same);
		const member = p.member ?? (clash ? undefined : same), key = member ?? (unnamed || clash ? `${session}:${name}` : name);
		return { key, member, unnamed, name: names.get(member) ?? p.name };
	};
}

/* A session's games in the order they were played. A court without a score counts as one game, with a score of null. */
const gamesIn = s => s.rounds.flatMap(r => r.matches).flatMap(({ a, b, games }) => (games.length ? games : [{ a, b, score: null }]));

/* Totals over some hosted sessions, as { id, state }, oldest first. Each player has how many rounds they partnered and
   played against the others, by the others' id. With several sessions, unnamed players count in the results without
   being listed. list has the names on each side of every game, and is only for one session. */
export function summarise(hosted, members) {
	const people = new Map(), games = [], list = [], whoIs = identify(members);
	const person = (p, session, s) => {
		const { key, ...about } = whoIs(p, session, s);
		if (!people.has(key)) people.set(key, { id: people.size, games: 0, rests: 0, won: 0, lost: 0, tied: 0, points: 0, partners: {}, opponents: {} });
		return Object.assign(people.get(key), about);
	};
	for (const { id, state: s } of hosted) {
		const who = new Map();
		for (const p of s.players) {
			const had = [played(s, p.id), rests(s, p.id)];
			if (!had[0] && !had[1]) continue;
			const one = person(p, id, s);
			who.set(p.id, one);
			one.games += had[0];
			one.rests += had[1];
		}
		const met = pairings(s.rounds);
		for (const what of ['partners', 'opponents']) for (const [pair, count] of met[what]) {
			const [x, y] = pair.split('|').map(p => who.get(p));
			if (!x || !y || x === y) continue;
			x[what][y.id] = (x[what][y.id] ?? 0) + count;
			y[what][x.id] = (y[what][x.id] ?? 0) + count;
		}
		for (const game of gamesIn(s)) {
			const [a, b] = [game.a, game.b].map(side => side.map(p => who.get(p)).filter(Boolean));
			list.push({ a: a.map(p => p.name), b: b.map(p => p.name), score: game.score });
			if (!game.score) continue;
			const margin = game.score[0] - game.score[1], won = winner(game);
			for (const [side, name, by] of [[a, 'a', margin], [b, 'b', -margin]]) for (const p of side) {
				p[!won ? 'tied' : won === name ? 'won' : 'lost']++;
				p.points += by;
			}
			games.push({ a: a.map(p => p.id), b: b.map(p => p.id), margin });
		}
	}
	const ratings = adjusted(games, people.size);
	const players = [...people.values()].map(p => ({ ...p, adjusted: ratings[p.id] }));
	return {
		sessions: hosted.length,
		rounds: hosted.reduce((sum, h) => sum + h.state.rounds.length, 0),
		games: list.length,
		scored: games.length,
		list: hosted.length < 2 ? list : [],
		players: players.filter(p => hosted.length < 2 || !p.unnamed).map(({ unnamed, ...p }) => p),
	};
}

/* One member's own results, for each session they had a round in, as { id, rests, games }. A game has the people on their
   side and the other, and the score with theirs first, or null without one. */
export function results(hosted, members, me) {
	const whoIs = identify(members);
	return hosted.map(({ id, state: s }) => {
		const who = new Map(s.players.map(p => [p.id, whoIs(p, id, s)])), mine = s.players.map(p => p.id).filter(p => who.get(p).key === me);
		const people = side => side.filter(p => who.has(p) && !mine.includes(p)).map(p => who.get(p)).map(({ key, name, unnamed }) => ({ id: key, name, unnamed }));
		const games = gamesIn(s).flatMap(({ a, b, score }) => {
			const [us, them, points] = b.some(p => mine.includes(p)) ? [b, a, score && [score[1], score[0]]] : [a, b, score];
			return us.some(p => mine.includes(p)) ? [{ partners: people(us), opponents: people(them), score: points }] : [];
		});
		const count = what => mine.reduce((sum, p) => sum + what(s, p), 0);
		return { id, rests: count(rests), rounds: count(played), games };
	}).filter(h => h.rests + h.rounds).map(({ rounds, ...h }) => h);
}

/* Every hosted session with a round, or the one asked for, with the scores the hosting phone doesn't have yet */
async function load(db, { group }, session = '') {
	const [{ results }, { results: sent }] = await Promise.all([
		db.prepare("SELECT id, state FROM hosted WHERE group_id = ?2 AND rounds > 0 AND (?1 = '' OR id = ?1) ORDER BY starts_at").bind(session, group).all(),
		db.prepare("SELECT hosted_id AS hosted, round, court, game, result FROM hosted_scores WHERE hosted_id IN (SELECT id FROM hosted WHERE group_id = ?2) AND (?1 = '' OR hosted_id = ?1) ORDER BY rowid").bind(session, group).all(),
	]);
	return results.map(({ id, state }) => ({
		id,
		state: addScores(JSON.parse(state), sent.filter(x => x.hosted === id).map(({ result, ...x }) => ({ ...x, ...JSON.parse(result) }))),
	}));
}
const everyone = async (db, { group }) => (await db.prepare('SELECT id, name, removed FROM members WHERE group_id = ?').bind(group).all()).results;

/* The group's stats, for every hosted session or the one asked for. Only ever sent to organisers. */
export async function stats(db, who, session) {
	const [hosted, members] = await Promise.all([load(db, who, session), everyone(db, who)]);
	if (session && !hosted.length) throw new Oops(404, 'That session has no rounds');
	return summarise(hosted, members);
}

/* Everyone with a name who had a round, as { id, name }, by the ids that results takes */
function people(hosted, members) {
	const list = new Map(), whoIs = identify(members);
	for (const { id, state: s } of hosted) for (const p of s.players) {
		const { key, unnamed, name } = whoIs(p, id, s);
		if (!unnamed && played(s, p.id) + rests(s, p.id)) list.set(key, { id: key, name });
	}
	return [...list.values()];
}

/* The stats of the person asking. Organisers can ask for another player's, and also get the players to pick from. */
export async function myStats(db, who, player = '') {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	if (player) needOrganiser(who);
	const [hosted, members] = await Promise.all([load(db, who), everyone(db, who)]), mine = results(hosted, members, player || who.me.id);
	if (who.role !== 'organiser') return { mine };
	const players = people(hosted, members);
	if (player && !players.some(p => p.id === player)) throw new Oops(404, 'That player has no stats');
	return { mine, players };
}
