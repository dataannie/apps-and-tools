import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');

test('text uses the four sizes in the spec, apart from the clock picker, your own court and full screen', () => {
	const css = read('styles.css') + read('host.css').split('/* Full screen.')[0];
	// At the phone's normal text size, --unit is 16px
	assert.match(css, /--unit:clamp\(16px,calc\(1rem\/1\.15\),32px\);--small:calc\(\.875\*var\(--unit\)\);--text:var\(--unit\);--number:calc\(1\.375\*var\(--unit\)\);--title:calc\(20px \+ var\(--unit\)\)/);
	assert.match(read('index.html'), /<meta name="text-scale" content="scale">/);
	const own = css.split('\n').filter(line => !/^(\.time>b|\.half|\.spot|#dial|@media.*\{\.spot)/.test(line));
	assert.deepEqual(own.filter(line => /font(?:-size)?:[^;}]*\dpx/.test(line)), []);
});

test('every card has a heading', () => {
	const files = readdirSync(new URL('../public/', import.meta.url)).filter(f => f.endsWith('.js'));
	// A session's card is a button, with its date in bold
	const cards = files.flatMap(f => [...read(f).matchAll(/<(?:div|form|label|details)[^>]*class="(?:card|month big)\b[^]{0,300}/g)].map(m => `${f}: ${m[0]}`));
	assert.ok(cards.length > 15);
	for (const card of cards) assert.match(card, /<h[12]|<summary/);
});

test('the two style sheets only share the icon class', () => {
	// host.css loads last, so a class styled in both would change the rest of the app
	const classes = name => new Set([...read(name).matchAll(/^[^{}@\n]*(?=\{)/gm)].flatMap(m => m[0].split(',')).filter(s => /^\.[\w-]+$/.test(s)));
	const main = classes('styles.css');
	assert.deepEqual([...classes('host.css')].filter(c => main.has(c)), ['.icon']);
});
