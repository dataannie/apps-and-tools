import test from 'node:test';
import assert from 'node:assert/strict';
import { paidBy } from '../public/timeline.js';

const list = [{ id: 'a', paidBy: 'x' }, { id: 'b', paidBy: 'y' }, { id: 'c', paidBy: 'x' }];

test('no person keeps every expense', () => {
	assert.deepEqual(paidBy(list, ''), list);
});

test('a person keeps only what they paid', () => {
	assert.deepEqual(paidBy(list, 'x').map(e => e.id), ['a', 'c']);
});

test('someone who paid nothing gives an empty list', () => {
	assert.deepEqual(paidBy(list, 'z'), []);
});
