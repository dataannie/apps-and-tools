/* A player's own games are { partners, opponents, score }, with their side's points first. A game without a score has null,
   and isn't part of their results. */
export const scored = games => games.filter(g => g.score);

/* Adding up games with a score */
export function totals(games) {
	const t = { games: games.length, won: 0, lost: 0, tied: 0, points: 0 };
	for (const { score: [us, them] } of games) {
		t[us > them ? 'won' : us < them ? 'lost' : 'tied']++;
		t.points += us - them;
	}
	return t;
}

/* The player's results with each partner, or against each opponent. games counts the ones without a score too. side is 'partners' or 'opponents'. */
export function perPerson(games, side) {
	const met = new Map();
	for (const game of games) for (const p of game[side]) met.set(p.id, { ...p, games: [...(met.get(p.id)?.games ?? []), game] });
	return [...met.values()].map(p => ({ ...p, ...totals(scored(p.games)), games: p.games.length }));
}
