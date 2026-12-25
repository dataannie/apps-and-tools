import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const file = path => readFileSync(new URL('../public' + path, import.meta.url));

test('the home screen icons exist at the sizes the manifest gives', () => {
	const { icons } = JSON.parse(file('/manifest.webmanifest'));
	assert.ok(icons.length);
	for (const { src, sizes } of icons) {
		const png = file(src);
		assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
	}
});

test('every file the page links to exists', () => {
	for (const [, path] of file('/index.html').toString().matchAll(/(?:href|src)="(\/[^"]+)"/g)) assert.ok(file(path).length, path);
});

test('every app file is kept on the phone, so the app opens without reception', () => {
	const saved = [...file('/sw.js').toString().matchAll(/^\t'(.+)',$/gm)].map(m => m[1]);
	const files = readdirSync(new URL('../public', import.meta.url), { recursive: true, withFileTypes: true })
		.filter(f => f.isFile() && !/^(_headers|index\.html|sw\.js)$|LICENSE/.test(f.name))
		.map(f => `${f.parentPath}/${f.name}`.split('/public')[1].replace('//', '/'));
	assert.deepEqual([...saved].sort(), ['/', ...files].sort());
});
