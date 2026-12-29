import test from 'node:test';
import assert from 'node:assert/strict';
import { EVERYDAY, PICKLEBALL } from '../src/code-words.js';
import { keyOf, makeCode, withNewCode } from '../src/codes.js';
import { migrate } from '../src/schema.js';
import { phone, setup } from './phone.js';

test('codes are pickleball words and one everyday word, all different', () => {
	for (const [role, count] of [['member', 2], ['organiser', 3]]) for (let i = 0; i < 200; i++) {
		const words = makeCode(role).split('-'), last = words.pop();
		assert.equal(words.length, count);
		assert.ok(words.every(w => PICKLEBALL.includes(w)) && EVERYDAY.includes(last));
		assert.equal(new Set([...words, last]).size, count + 1);
	}
});

test('the word lists have no repeats, and enough words to make codes hard to guess', () => {
	for (const list of [PICKLEBALL, EVERYDAY]) {
		assert.equal(new Set(list).size, list.length);
		assert.ok(list.every(w => /^[a-z]{3,10}$/.test(w)));
	}
	assert.ok(PICKLEBALL.length * (PICKLEBALL.length - 1) * EVERYDAY.length > 7e6);
});

test('capitals and spaces do not matter in a code', () => {
	for (const typed of ['dink-paddle-maple', ' Dink Paddle  Maple ', 'DINK - paddle-maple']) assert.equal(keyOf(typed), 'dink-paddle-maple');
	for (const typed of [undefined, null, 5, {}]) assert.equal(keyOf(typed), '');
});

test('a code another group has is not used', async () => {
	let tries = 0;
	assert.equal(await withNewCode('member', async () => {
		if (++tries < 3) throw new Error('UNIQUE constraint failed: group_codes.key');
		return 'saved';
	}), 'saved');
	await assert.rejects(withNewCode('member', async () => { throw new Error('UNIQUE'); }));
});

test('codes from before there were several groups keep working', async () => {
	const env = { ...setup(), MEMBER_CODE: 'old', ORGANISER_CODE: 'old' };
	await migrate(env.DB);
	await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('member_code', 'My Rally'), ('organiser_code', 'four-unrelated words')").run();
	assert.equal((await phone(env).code('my rally')).role, 'member');
	assert.equal((await phone(env).code('Four-unrelated words')).role, 'organiser');
	assert.equal((await phone(env).code('old')).status, 403);
});
