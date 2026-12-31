import test from 'node:test';
import assert from 'node:assert/strict';
import { forgetRates, rate } from '../src/rates.js';

/* Replace the network for one test, counting the calls */
async function withFetch(reply, run) {
	const real = globalThis.fetch, calls = [];
	globalThis.fetch = async url => (calls.push(String(url)), reply(calls.length));
	forgetRates();
	try { await run(calls); } finally { globalThis.fetch = real; forgetRates(); }
}
const ok = value => Response.json({ rate: value, date: '2026-12-30' });

test('a rate is fetched once for a few minutes, then again', () => withFetch(() => ok(0.65), async calls => {
	const t = 1_000_000;
	assert.deepEqual(await rate('USD', 'AUD', t), { rate: 0.65, date: '2026-12-30' });
	await rate('USD', 'AUD', t + 60_000);
	assert.equal(calls.length, 1);
	await rate('USD', 'AUD', t + 6 * 60_000);
	assert.equal(calls.length, 2);
}));

test('asking for the same pair at once makes one call, and different pairs make their own', () => withFetch(() => ok(1.5), async calls => {
	await Promise.all([rate('USD', 'AUD'), rate('USD', 'AUD'), rate('JPY', 'AUD')]);
	assert.equal(calls.length, 2);
}));

test('a failed lookup is not kept', () => withFetch(n => (n === 1 ? new Response('no', { status: 500 }) : ok(2)), async calls => {
	await assert.rejects(rate('USD', 'AUD'), { status: 502 });
	assert.equal((await rate('USD', 'AUD')).rate, 2);
	assert.equal(calls.length, 2);
}));
