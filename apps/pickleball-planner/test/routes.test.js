import test from 'node:test';
import assert from 'node:assert/strict';
import { read, write } from '../public/routes.js';

const id = crypto.randomUUID();

test('every page has its own address, which opens that page', () => {
	const pages = [
		{ tab: 'stats' }, { tab: 'stats', view: 'everyone' }, { tab: 'venues' }, { tab: 'group' }, { open: id }, { hosting: id },
		...['players', 'courts', 'full'].map(view => ({ hosting: id, view })),
	];
	assert.equal(new Set(pages.map(write)).size, pages.length);
	for (const page of pages) assert.deepEqual(read(write(page)), { tab: 'sessions', open: '', hosting: '', view: '', ...page });
});

test('a session link already shared in the group chat still works', () => {
	assert.equal(read(`#session-${id}`).open, id);
	assert.equal(write({ open: id }), `#session-${id}`);
});

test('the sessions list has a plain address', () => {
	assert.equal(write({ tab: 'sessions' }), '');
});

test('an address the app never made opens nothing', () => {
	for (const hash of ['', '#', '#costs', '#venues/everyone', '#stats/players', '#session-', '#live-', `#live-${id}/scores`, `#session-${id}"><b>`]) assert.equal(read(hash), null);
});
