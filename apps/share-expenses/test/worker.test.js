import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';

const get = (path, env) => worker.fetch(new Request('https://example.com' + path), env);

test('the app says whether this is the test version', async () => {
	assert.deepEqual(await (await get('/api/config', { DB: fakeD1(), APP_ENV: 'live' })).json(), { test: false, demo: false, receipts: false });
	assert.deepEqual(await (await get('/api/config', { DB: fakeD1(), APP_ENV: 'test' })).json(), { test: true, demo: true, receipts: false });
});

test('API replies are not indexed or cached', async () => {
	const { headers } = await get('/api/config', { DB: fakeD1(), APP_ENV: 'live' });
	assert.match(headers.get('X-Robots-Tag'), /noindex/);
	assert.equal(headers.get('Cache-Control'), 'no-store');
});

test('unknown API paths are not found', async () => {
	assert.equal((await get('/api/nope', { DB: fakeD1(), APP_ENV: 'live' })).status, 404);
});

test('changes only come from the app\'s own pages', async () => {
	const res = await worker.fetch(new Request('https://example.com/api/groups/create', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' }), { DB: fakeD1(), APP_ENV: 'live' });
	assert.equal(res.status, 403);
});

test('a database error is hidden from the page', async t => {
	t.mock.method(console, 'error', () => {});
	const DB = { prepare() { throw new Error('secret detail'); } };
	const res = await get('/api/config', { DB, APP_ENV: 'live' });
	assert.equal(res.status, 500);
	assert.doesNotMatch(await res.text(), /secret/);
});
