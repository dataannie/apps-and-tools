import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';

const get = (path, env) => worker.fetch(new Request('https://example.com' + path), env);
const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));

test('the app says whether this is the test version', async () => {
	assert.deepEqual(await (await get('/api/me', { DB: fakeD1(), APP_ENV: 'live' })).json(), { test: false, role: '', me: null });
	assert.deepEqual(await (await get('/api/me', { DB: fakeD1(), APP_ENV: 'test' })).json(), { test: true, role: '', me: null });
});

test('API replies are not indexed or cached', async () => {
	const { headers } = await get('/api/me', { DB: fakeD1(), APP_ENV: 'live' });
	assert.match(headers.get('X-Robots-Tag'), /noindex/);
	assert.equal(headers.get('Cache-Control'), 'no-store');
});

test('unknown API paths are not found', async () => {
	assert.equal((await get('/api/nope', { DB: fakeD1(), APP_ENV: 'live' })).status, 404);
});

test('a database error is hidden from the page', async t => {
	t.mock.method(console, 'error', () => {});
	const DB = { prepare() { throw new Error('secret detail'); } };
	const res = await get('/api/me', { DB, APP_ENV: 'live' });
	assert.equal(res.status, 500);
	assert.doesNotMatch(await res.text(), /secret/);
});

test('test links never use the real database', () => {
	const [live] = config.d1_databases, [preview] = config.previews.d1_databases;
	assert.equal(live.binding, 'DB');
	assert.equal(preview.binding, 'DB');
	assert.notEqual(live.database_id, preview.database_id);
	assert.equal(config.vars.APP_ENV, 'live');
	assert.equal(config.previews.vars.APP_ENV, 'test');
});

test('preview links are off for the real app', () => {
	assert.equal(config.preview_urls, false);
});

test('the real codes are not in the settings file', () => {
	assert.deepEqual(Object.keys(config.vars), ['APP_ENV', 'ADMIN_NAME']);
});
