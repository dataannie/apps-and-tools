/* Who plays in a round, and who plays with whom. The same rng always gives the same round. */

/* mulberry32: small, fast and good enough for shuffling */
export function seeded(seed) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function shuffle(items, rng) {
	const list = [...items];
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}

export const seats = court => (court.singles ? 2 : 4);

/* The mix of courts that gets the most people playing. Doubles win when singles would seat the same number. */
export function courtsToFill(courts, count) {
	const doubles = courts.filter(c => !c.singles), singles = courts.filter(c => c.singles);
	let best = { doubles: 0, singles: 0, seated: -1 };
	for (let d = 0; d <= doubles.length && d * 4 <= count; d++) {
		const s = Math.min(singles.length, Math.floor((count - d * 4) / 2)), seated = d * 4 + s * 2;
		if (seated >= best.seated) best = { doubles: d, singles: s, seated };
	}
	const chosen = [...doubles.slice(0, best.doubles), ...singles.slice(0, best.singles)];
	return courts.filter(c => chosen.includes(c));
}

/* The fewest games go first. On a tie, whoever has waited as long as anyone should plays, then it's random, so that groups mix.
   players have { id, games, waited }, where waited is how many rounds in a row they've rested. */
export function choosePlayers(players, count, rng) {
	const most = Math.max(1, Math.floor(players.length / count)), due = p => p.waited >= most;
	const tie = new Map(players.map(p => [p.id, rng()]));
	return [...players].sort((a, b) => a.games - b.games || due(b) - due(a) || tie.get(a.id) - tie.get(b.id)).slice(0, count);
}

export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/* What makes a line-up worse. Sharing a court again costs more each time, and costs more still right after
   the last round. A repeat partner is worse than a repeat opponent. */
const MET = 2, PARTNER = 6, RECENT = 8;
/* With even matching on: uneven teams, and different levels on one court */
const UNEVEN = 8, MIXED = 12;
/* Singles again for someone whose games have all been singles, when there are doubles courts too */
const SINGLES = 200;
const TRIES = 150;

/* Order players into courts, as [a, a, b, b] for doubles or [a, b] for singles. Starts from many random orders and
   swaps pairs while that helps. history has partners and met, which count each pair, and recent, the pairs from the
   last round. It also has singles, the share of each player's games that were singles. skill has a mode ('teams' or 'similar') and each player's level, from 1 to 3. */
export function arrange(players, sizes, history, rng, skill = { mode: 'off' }) {
	const n = players.length, against = new Array(n * n).fill(0), together = new Array(n * n).fill(0);
	const level = players.map(id => (skill.mode === 'off' ? 2 : skill.level(id)));
	players.forEach((a, i) => players.forEach((b, j) => {
		if (i === j) return;
		const key = pairKey(a, b), partnered = history.partners.get(key) ?? 0, met = history.met.get(key) ?? 0;
		const apart = skill.mode === 'similar' ? MIXED * (level[i] - level[j]) ** 2 : 0;
		const base = MET * met * met + (history.recent.has(key) ? RECENT : 0) + apart;
		against[i * n + j] = base + partnered;
		together[i * n + j] = base + PARTNER * partnered * partnered;
	}));

	const mixed = new Set(sizes).size > 1, turn = players.map(id => (mixed ? Math.round(SINGLES * (history.singles.get(id) ?? 0)) : 0));
	const starts = [], courtAt = [], teamAt = [];
	sizes.forEach((size, court) => {
		starts.push(courtAt.length);
		for (let seat = 0; seat < size; seat++) {
			courtAt.push(court);
			teamAt.push(seat < size / 2 ? 0 : 1);
		}
	});
	const cost = (order, court) => {
		const s = starts[court], a = order[s], b = order[s + 1];
		if (sizes[court] === 2) return against[a * n + b] + turn[a] + turn[b] + (skill.mode === 'off' ? 0 : UNEVEN * (level[a] - level[b]) ** 2);
		const c = order[s + 2], d = order[s + 3];
		return together[a * n + b] + together[c * n + d] + against[a * n + c] + against[a * n + d] + against[b * n + c] + against[b * n + d]
			+ UNEVEN * (level[a] + level[b] - level[c] - level[d]) ** 2;
	};
	const total = order => sizes.reduce((sum, _, court) => sum + cost(order, court), 0);

	const indexes = players.map((_, i) => i);
	let best = shuffle(indexes, rng), bestCost = total(best);
	for (let tries = 0; tries < TRIES && bestCost > 0; tries++) {
		const order = tries ? shuffle(indexes, rng) : [...best];
		for (let better = true; better;) {
			better = false;
			for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
				const ci = courtAt[i], cj = courtAt[j];
				// Swapping partners, or the two sides of a singles court, changes nothing
				if (ci === cj && (teamAt[i] === teamAt[j] || sizes[ci] === 2)) continue;
				const now = () => cost(order, ci) + (ci === cj ? 0 : cost(order, cj));
				const before = now();
				[order[i], order[j]] = [order[j], order[i]];
				if (now() < before) better = true;
				else [order[i], order[j]] = [order[j], order[i]];
			}
		}
		const c = total(order);
		if (c < bestCost) [best, bestCost] = [order, c];
	}
	return best.map(i => players[i]);
}
