/* Putting the Stats tab's rows in order. Each measure returns the values to compare, most important first. */
/* A tie counts as half a win */
export const rate = p => (p.won + p.tied / 2) / (p.won + p.lost + p.tied);
const near = n => Math.round(n * 1e6);
export const MEASURES = {
	adjusted: p => [near(p.adjusted), p.points],
	wins: p => [p.won, rate(p), p.points],
	points: p => [p.points, near(p.adjusted)],
};
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
const highest = (x, y) => y.map((v, i) => v - x[i]).find(d => d) ?? 0;

/* Everyone with a score, best first, each with their place. Players who are level share one: 1, 2, 2, 4. */
export function ranked(players, by) {
	const rows = players.filter(p => p.won + p.lost + p.tied).map(p => ({ ...p, order: MEASURES[by](p) }))
		.sort((a, b) => highest(a.order, b.order) || byName(a, b));
	rows.forEach((p, i) => { p.place = i && !highest(rows[i - 1].order, p.order) ? rows[i - 1].place : i + 1; });
	return rows;
}

/* Rows by one of their columns, then by name */
export const sortedBy = (rows, { key, down }) =>
	[...rows].sort((a, b) => (key === 'name' ? byName(a, b) : a[key] - b[key]) * (down ? -1 : 1) || byName(a, b));
