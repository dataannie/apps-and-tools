import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, search } from '../public/ui.js';

const names = ['Sam', 'Priya', 'Sal', 'Jo'].map((name, i) => ({ id: String(i), name }));
const found = typed => { const { list, add } = search(names, typed); return [list.map(n => n.name), add]; };

test('search matches the start of a name, in alphabetical order', () => {
	assert.deepEqual(found(''), [['Jo', 'Priya', 'Sal', 'Sam'], '']);
	assert.deepEqual(found('SA'), [['Sal', 'Sam'], 'SA']);
	assert.deepEqual(found('am'), [[], 'am']);
});

test('an exact match is not offered as a new name', () => {
	assert.deepEqual(found(' sam '), [['Sam'], '']);
});

test('names are escaped', () => {
	assert.equal(esc('<b>"Jo"</b>'), '&lt;b&gt;&quot;Jo&quot;&lt;/b&gt;');
});
