import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join } from './phone.js';

const visit = 'f3a1c1de-0000-4000-8000-000000000000';
/* Stand in for Google, and record what it was asked */
function fakeGoogle(t, reply, status = 200) {
	const asked = [];
	t.mock.method(globalThis, 'fetch', async (url, options) => {
		asked.push({ url, ...options });
		return Response.json(reply, { status });
	});
	t.mock.method(console, 'error', () => {});
	return asked;
}
const suggestion = { placePrediction: { placeId: 'abc_1', structuredFormat: { mainText: { text: 'Example Hall' }, secondaryText: { text: 'Sample St, Brisbane QLD' } } } };

test('organisers get suggestions, and the key stays on the server', async t => {
	const { env, jo } = await group(), asked = fakeGoogle(t, { suggestions: [suggestion] });
	env.GOOGLE_PLACES_KEY = 'secret-key';
	const reply = await jo.post('places/suggest', { typed: 'exam', visit });
	assert.deepEqual(reply.places, [{ id: 'abc_1', name: 'Example Hall', area: 'Sample St, Brisbane QLD' }]);
	assert.equal(asked[0].headers['X-Goog-Api-Key'], 'secret-key');
	assert.deepEqual(JSON.parse(asked[0].body).includedRegionCodes, ['au']);
	assert.ok(!JSON.stringify([reply, await jo.me()]).includes('secret-key'));
	assert.equal((await jo.me()).maps, true);

	const sam = await join(env, 'Sam');
	assert.equal((await sam.post('places/suggest', { typed: 'exam', visit })).status, 403);
	assert.equal((await sam.me()).maps, undefined);
	assert.equal(asked.length, 1);
});

test('picking a place gets its address', async t => {
	const { env, jo } = await group(), asked = fakeGoogle(t, { formattedAddress: '1 Sample St, Brisbane QLD 4000, Australia' });
	env.GOOGLE_PLACES_KEY = 'k';
	assert.equal((await jo.post('places/address', { id: 'abc_1', visit })).address, '1 Sample St, Brisbane QLD 4000');
	assert.equal(asked[0].url, `https://places.googleapis.com/v1/places/abc_1?languageCode=en-AU&sessionToken=${visit}`);
	assert.equal((await jo.post('places/address', { id: '../x', visit })).address, '');
	assert.equal(asked.length, 1);
});

test('there are no suggestions without a key, for short names or when Google fails', async t => {
	const { env, jo } = await group(), asked = fakeGoogle(t, { error: {} }, 500);
	assert.deepEqual((await jo.post('places/suggest', { typed: 'exam', visit })).places, []);
	env.GOOGLE_PLACES_KEY = 'k';
	assert.deepEqual((await jo.post('places/suggest', { typed: 'ex', visit })).places, []);
	assert.equal(asked.length, 0);
	const failed = await jo.post('places/suggest', { typed: 'exam', visit });
	assert.deepEqual([failed.status, failed.places], [200, []]);
});

test('searches stop at the daily limit', async t => {
	const { env, jo } = await group(), asked = fakeGoogle(t, { suggestions: [suggestion] });
	env.GOOGLE_PLACES_KEY = 'k';
	await jo.post('places/suggest', { typed: 'exam', visit });
	await env.DB.prepare('UPDATE place_searches SET used = 299').run();
	assert.equal((await jo.post('places/suggest', { typed: 'exam', visit })).places.length, 1);
	assert.equal((await jo.post('places/suggest', { typed: 'exam', visit })).places.length, 0);
	assert.equal(asked.length, 2);
});
