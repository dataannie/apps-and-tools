import test from 'node:test';
import assert from 'node:assert/strict';
import { toMinor, toMajor, money } from '../public/money.js';

test('typed amounts convert to cents exactly', () => {
	const cases = [[1.005, 101], [0.29, 29], [1.15, 115], [8.345, 835], [0.1 + 0.2, 30], [19.99, 1999], [4.35, 435], [1.255, 126], [0, 0], [12, 1200], [0.07, 7]];
	for (const [typed, cents] of cases) assert.equal(toMinor(typed, 'AUD'), cents, `${typed}`);
});

test('currencies without cents round to whole units', () => {
	assert.equal(toMinor(1.5, 'JPY'), 2);
	assert.equal(toMinor(2.5, 'JPY'), 3);
	assert.equal(toMinor(1700, 'JPY'), 1700);
});

test('negative amounts round away from zero on halves', () => {
	assert.equal(toMinor(-1.005, 'AUD'), -101);
	assert.equal(toMinor(-0.29, 'AUD'), -29);
});

test('very small and very large amounts still convert', () => {
	assert.equal(toMinor(1e-7, 'AUD'), 0);
	assert.equal(toMinor(9999999999, 'AUD'), 999999999900);
});

test('cents convert back and format by currency', () => {
	assert.equal(toMajor(101, 'AUD'), 1.01);
	assert.equal(money(101, 'AUD'), '$1.01');
	assert.equal(money(1700, 'JPY'), 'JPY\u00a01,700');
});
