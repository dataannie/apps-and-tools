import test from 'node:test';
import assert from 'node:assert/strict';
import { perPerson, totals } from '../public/results.js';

const [kat, ben, lee] = ['Kat', 'Ben', 'Lee'].map(name => ({ id: name.toLowerCase(), name }));
const games = [
	{ partners: [kat], opponents: [ben, lee], score: [11, 5] },
	{ partners: [kat], opponents: [ben, lee], score: [8, 11] },
	{ partners: [ben], opponents: [kat, lee], score: [7, 7] },
	{ partners: [], opponents: [ben], score: [11, 9] },
];

test("a player's games add up", () => {
	assert.deepEqual(totals(games), { games: 4, won: 2, lost: 1, tied: 1, points: 5 });
	assert.deepEqual(totals([]), { games: 0, won: 0, lost: 0, tied: 0, points: 0 });
});

test('results are kept for each partner and each opponent', () => {
	const list = side => perPerson(games, side).map(p => [p.name, p.won, p.lost, p.tied, p.points]);
	assert.deepEqual(list('partners'), [['Kat', 1, 1, 0, 3], ['Ben', 0, 0, 1, 0]]);
	assert.deepEqual(list('opponents'), [['Ben', 2, 1, 0, 5], ['Lee', 1, 1, 1, 3], ['Kat', 0, 0, 1, 0]]);
});

test("a game without a score is counted, but isn't in the results", () => {
	const list = side => perPerson([...games, { partners: [lee], opponents: [kat, ben], score: null }], side).map(p => [p.name, p.games, p.won, p.lost, p.tied, p.points]);
	assert.deepEqual(list('partners'), [['Kat', 2, 1, 1, 0, 3], ['Ben', 1, 0, 0, 1, 0], ['Lee', 1, 0, 0, 0, 0]]);
	assert.deepEqual(list('opponents')[0], ['Ben', 4, 2, 1, 0, 5]);
});
