import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, press } from '../public/calc.js';

const type = (keys, places) => [...keys].reduce((e, k) => press(e, k === 'B' ? 'back' : k, places), '');

test('digits build a number, and back removes the last key', () => {
	assert.equal(type('120'), '120');
	assert.equal(type('120BB'), '1');
});

test('only two digits can follow the point, or none for yen', () => {
	assert.equal(type('1.234'), '1.23');
	assert.equal(type('1.234', 0), '1234');
	assert.equal(type('.5'), '0.5');
	assert.equal(type('1..5'), '1.5');
	assert.equal(type('1.5.5'), '1.55');
});

test('a number does not start with extra zeros', () => {
	assert.equal(type('007'), '7');
	assert.equal(type('0.07'), '0.07');
});

test('an operator needs a number first and replaces the one before it', () => {
	assert.equal(type('+5'), '5');
	assert.equal(type('5+×'), '5×');
	assert.equal(type('5.+'), '5+');
	assert.equal(type('5−2'), '5-2');
});

test('numbers have a length limit', () => {
	assert.equal(type('123456789012'), '1234567890');
});

test('sums work out, with times and divide first', () => {
	assert.equal(evaluate('12.5+30'), 42.5);
	assert.equal(evaluate('100-20-30'), 50);
	assert.equal(evaluate('2+3×4'), 14);
	assert.equal(evaluate('10÷4'), 2.5);
	assert.equal(evaluate('2×3×4'), 24);
	assert.equal(evaluate('200'), 200);
	assert.equal(evaluate('12.'), 12);
});

test('an unfinished or impossible sum has no value', () => {
	assert.equal(evaluate(''), null);
	assert.equal(evaluate('5+'), null);
	assert.equal(evaluate('5÷0'), null);
});
