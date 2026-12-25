import test from 'node:test';
import assert from 'node:assert/strict';
import { ranked, sortedBy } from '../public/ranks.js';

test('level players share a place, and anyone without a score is left out', () => {
	const p = (name, won, lost, points, adjusted, tied = 0) => ({ name, won, lost, tied, points, adjusted });
	const all = [p('Dee', 1, 1, 0, -1), p('Cy', 2, 1, 5, 0.5), p('Al', 3, 0, 2, 0.1), p('Bo', 2, 1, 5, 0.5), p('Eve', 0, 0, 0, 0)];
	const places = by => ranked(all, by).map(x => `${x.place} ${x.name}`);
	assert.deepEqual(places('wins'), ['1 Al', '2 Bo', '2 Cy', '4 Dee']);
	assert.deepEqual(places('adjusted'), ['1 Bo', '1 Cy', '3 Al', '4 Dee']);
	assert.deepEqual(places('points'), ['1 Bo', '1 Cy', '3 Al', '4 Dee']);
	assert.deepEqual(sortedBy([{ name: 'P10', games: 1 }, { name: 'P2', games: 1 }, { name: 'Al', games: 3 }], { key: 'games', down: true }).map(x => x.name), ['Al', 'P2', 'P10']);
});
