import test from 'node:test';
import assert from 'node:assert/strict';
import { shares } from '../src/split.js';
import { splitEven } from '../public/even.js';

const total = list => list.reduce((s, x) => s + x.amount, 0);

test('an even split gives odd cents to the first people and always adds up', () => {
	assert.deepEqual(splitEven(1000, ['a', 'b', 'c']), [{ member: 'a', amount: 334 }, { member: 'b', amount: 333 }, { member: 'c', amount: 333 }]);
	for (const [sum, n] of [[1, 3], [100, 7], [99999, 4], [5, 5]]) {
		assert.equal(total(splitEven(sum, Array.from({ length: n }, (_, i) => String(i)))), sum);
	}
});

test('an even split keeps the group order and leaves out unticked people', () => {
	assert.deepEqual(shares(300, { type: 'even', members: ['c', 'a'] }, ['a', 'b', 'c']).map(s => s.member), ['a', 'c']);
});

test('an even split needs people from the group', () => {
	assert.throws(() => shares(300, { type: 'even', members: [] }, ['a']), { status: 400 });
	assert.throws(() => shares(300, { type: 'even', members: ['z'] }, ['a']), { status: 400 });
});

test('exact amounts must add up, and zero means left out', () => {
	assert.deepEqual(shares(300, { type: 'exact', shares: { a: 100, b: 200, c: 0 } }, ['a', 'b', 'c']), [{ member: 'a', amount: 100 }, { member: 'b', amount: 200 }]);
	assert.throws(() => shares(300, { type: 'exact', shares: { a: 100, b: 100 } }, ['a', 'b']), { status: 400 });
	assert.throws(() => shares(300, { type: 'exact', shares: { a: 350, b: -50 } }, ['a', 'b']), { status: 400 });
	assert.throws(() => shares(300, { type: 'exact', shares: { a: 1.5, b: 298.5 } }, ['a', 'b']), { status: 400 });
});

test('a split needs a type', () => {
	assert.throws(() => shares(300, undefined, ['a']), { status: 400 });
	assert.throws(() => shares(300, { type: 'other' }, ['a']), { status: 400 });
});
