import { Oops } from './http.js';
import { addScores, pairings, played, rests } from '../public/rounds.js';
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

/* Totals over some hosted sessions, as { id, state }, oldest first. Each player has how many rounds they partnered and
   played against the others, by the others' id. A visitor with a member's name counts as that member, unless that
   member is in the session too. A numbered player or a guest is someone different each time, so with several sessions
   they count in the results without being listed. */
const UNNAMED = /^P\d+$|'s guest( \d+)?$/i;
export function summarise(hosted, members) {
	const names = new Map(members.map(m => [m.id, m.name])), ids = new Map(members.filter(m => !m.removed).map(m => [m.name.toLowerCase(), m.id]));
	const people = new Map(), games = [];
	const person = (p, session, s) => {
		const unnamed = !p.member && UNNAMED.test(p.name), name = p.name.toLowerCase(), same = ids.get(name);
		const clash = !p.member && s.players.some(q => q.member && q.member === same);
		const member = p.member ?? (clash ? undefined : same), key = member ?? (unnamed || clash ? `${session}:${name}` : name);
		if (!people.has(key)) people.set(key, { id: people.size, member, unnamed, games: 0, rests: 0, won: 0, lost: 0, tied: 0, points: 0, partners: {}, opponents: {} });
		return Object.assign(people.get(key), { name: names.get(member) ?? p.name });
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
		for (const game of s.rounds.flatMap(r => r.matches).flatMap(m => m.games)) {
			const [a, b] = [game.a, game.b].map(side => side.map(p => who.get(p)).filter(Boolean)), margin = game.score[0] - game.score[1], won = winner(game);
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
		scored: games.length,
		players: players.filter(p => hosted.length < 2 || !p.unnamed).map(({ unnamed, ...p }) => p),
	};
}

/* The Stats tab, for every hosted session or the one asked for. Only ever sent to organisers. */
export async function stats(db, session) {
	const { results } = await db.prepare("SELECT id, state FROM hosted WHERE rounds > 0 AND (?1 = '' OR id = ?1) ORDER BY starts_at").bind(session).all();
	if (session && !results.length) throw new Oops(404, 'That session has no rounds');
	const sent = (await db.prepare("SELECT hosted_id AS hosted, round, court, game, result FROM hosted_scores WHERE ?1 = '' OR hosted_id = ?1 ORDER BY rowid").bind(session).all()).results;
	const hosted = results.map(({ id, state }) => ({
		id,
		state: addScores(JSON.parse(state), sent.filter(x => x.hosted === id).map(({ result, ...x }) => ({ ...x, ...JSON.parse(result) }))),
	}));
	return summarise(hosted, (await db.prepare('SELECT id, name, removed FROM members').all()).results);
}
