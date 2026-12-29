import test from 'node:test';
import assert from 'node:assert/strict';
import { isGame, lineUpOf, lineUps, loserKeeps, losingScore, winBy, winner } from '../public/scores.js';

const match = { a: ['w', 'x'], b: ['y', 'z'] };

test('win by 2 is usual to 11 and 15, and by 1 from 21', () => {
	assert.deepEqual([11, 15, 21, 25].map(target => winBy({ target })), [2, 2, 1, 1]);
	assert.equal(winBy({ target: 11, winBy: 1 }), 1);
});

test('a score past the target has a usual losing score', () => {
	assert.equal(losingScore({ target: 11 }, 12), 10);
	assert.equal(losingScore({ target: 21 }, 22), 21);
	assert.equal(losingScore({ target: 11 }, 11), null);
	assert.equal(losingScore({ target: 1, winBy: 2 }, 2), 0);
});

test("a picked losing score stays when the winners' score changes, if it fits", () => {
	const s = { target: 11 };
	assert.deepEqual([[11, 12, null], [12, 13, 10], [12, 11, 10]].map(x => loserKeeps(s, ...x)), [10, 11, null]);
	assert.deepEqual([[11, 12, 8], [15, 16, 14], [11, 10, 9], [16, 15, 15]].map(x => loserKeeps(s, ...x)), [8, 14, 9, 13]);
	assert.equal(loserKeeps(s, 11, 10, 10), null);
});

test('four players can pair up three ways', () => {
	assert.equal(new Set(lineUps(match).map(l => [...l.a].sort().join(''))).size, 3);
	assert.equal(lineUps({ a: ['w'], b: ['x'] }).length, 1);
	assert.equal(lineUpOf({ a: ['z', 'y'], b: ['x', 'w'] }, match), 0);
	assert.equal(lineUpOf({ a: ['w', 'q'], b: ['x', 'z'] }, match), -1);
});

test('any whole score between the court\'s own players counts, ties included', () => {
	const game = (score, sides = match) => isGame({ ...sides, score }, match);
	assert.ok(game([11, 3]) && game([6, 6]));
	assert.ok(!game([11]) && !game([11, -1]) && !game([1.5, 2]) && !game([11, 3], { a: ['w'], b: ['x'] }));
	assert.deepEqual([[11, 3], [3, 11], [6, 6]].map(score => winner({ score })), ['a', 'b', '']);
});
