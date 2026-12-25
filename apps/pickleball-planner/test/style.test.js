import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');

test('text uses the four sizes in the spec, apart from the clock picker and full screen', () => {
	const css = read('styles.css') + read('host.css').split('/* Full screen */')[0];
	const own = css.split('\n').filter(line => !line.startsWith('.time>b'));
	const sizes = own.flatMap(line => [...line.matchAll(/font(?:-size)?:[^;}]*?(\d+)px/g)].map(m => +m[1]));
	assert.deepEqual([...new Set(sizes)].sort((a, b) => a - b), [14, 16, 22, 36]);
});

test('every card has a heading', () => {
	const files = readdirSync(new URL('../public/', import.meta.url)).filter(f => f.endsWith('.js'));
	// A session's card is a button, with its date in bold
	const cards = files.flatMap(f => [...read(f).matchAll(/<(?:div|form|label|details)[^>]*class="(?:card|month big)\b[^]{0,300}/g)].map(m => `${f}: ${m[0]}`));
	assert.ok(cards.length > 15);
	for (const card of cards) assert.match(card, /<h[12]|<summary/);
});
