/* Game scores. A game is { a, b, score }, where a and b are the ids on each side and score is their points. */
export const TARGETS = [11, 15, 21];
export const MOST_POINTS = 99, MOST_GAMES = 5;

/* The usual lead a winner needs: 2 in games to 11 or 15, and 1 in games of 21 or more */
export const winBy = s => s.winBy || (s.target >= 21 ? 1 : 2);
/* The winning side: 'a', 'b', or '' for a tie */
export const winner = ({ score: [a, b] }) => (a === b ? '' : a > b ? 'a' : 'b');
/* Going past the target means a game ran on until someone led by enough, so 12 in a game to 11 is usually 12-10.
   It's also the lowest the other side can have, as a game that stops early can be closer, such as 12-11.
   Null while any lower score is possible. */
export const losingScore = (s, points) => (points > s.target ? Math.max(0, points - winBy(s)) : null);

/* The other side's score once the winners have points: the usual one past the target, or low if that still fits */
export const loserKeeps = (s, points, low) => losingScore(s, points) ?? (low !== null && low < points ? low : null);
/* Whether two copies of a game have the same teams and score */
export const sameGame = (x, y) => JSON.stringify([x?.a, x?.b, x?.score]) === JSON.stringify([y?.a, y?.b, y?.score]);

export const isTarget = n => Number.isInteger(n) && n >= 1 && n <= MOST_POINTS;
const isPoints = n => Number.isInteger(n) && n >= 0 && n <= MOST_POINTS;

/* The ways a court's players can pair up: as drawn, then the two with partners switched */
export function lineUps({ a, b }) {
	if (a.length !== 2 || b.length !== 2) return [{ a, b }];
	return [{ a, b }, { a: [a[0], b[0]], b: [a[1], b[1]] }, { a: [a[0], b[1]], b: [a[1], b[0]] }];
}
const sameTeam = (x, y) => x.length === y.length && x.every(id => y.includes(id));
/* Which of a match's line-ups a game used, or -1 */
export const lineUpOf = (game, match) => lineUps(match).findIndex(l =>
	(sameTeam(game.a, l.a) && sameTeam(game.b, l.b)) || (sameTeam(game.a, l.b) && sameTeam(game.b, l.a)));

/* Timed rounds end early, so any whole-number score is fine, ties included */
export const isGame = (game, match) => game.score.length === 2 && game.score.every(isPoints) && lineUpOf(game, match) >= 0;
