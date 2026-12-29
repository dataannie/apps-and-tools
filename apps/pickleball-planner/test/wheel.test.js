import test from 'node:test';
import assert from 'node:assert/strict';
import { press, wheel } from '../public/wheel.js';

test('the wheel lists every whole number and starts on the current one', () => {
	const html = wheel('minutes', 'Minutes', 12, 1, 99, 'min');
	const rows = [...html.matchAll(/<div class="(chosen)?">(\d+)<\/div>/g)];
	assert.deepEqual(rows.map(r => +r[2]), Array.from({ length: 99 }, (_, i) => i + 1));
	assert.deepEqual(rows.filter(r => r[1]).map(r => r[2]), ['12']);
	assert.match(html, /name="minutes" value="12"/);
});

test('keys move the wheel and stop at each end', () => {
	assert.equal(press('ArrowDown', 12, 1, 99), 13);
	assert.equal(press('ArrowUp', 1, 1, 99), 1);
	assert.equal(press('PageDown', 97, 1, 99), 99);
	assert.equal(press('Home', 50, 1, 99), 1);
	assert.equal(press('Tab', 12, 1, 99), null);
});
