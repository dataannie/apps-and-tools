import test from 'node:test';
import assert from 'node:assert/strict';
import { savedAs } from '../public/words.js';
import { phone, setup } from './phone.js';

test('each type of code and each group is saved under its own name', async () => {
	const env = { ...setup(), ADMIN_CODE: 'grand-slam-champion' }, admin = phone(env);
	const start = await admin.code('grand-slam-champion');
	assert.equal(savedAs(start), 'pickleball-planner-super-admin');
	await admin.post('groups/rename', { id: 'first', name: 'Tuesday crew' });
	const { groups } = await admin.post('groups/create', { name: 'Weekend club' });
	const names = [];
	for (const { codes } of groups) for (const which of ['member', 'organiser']) names.push(savedAs(await phone(env).code(codes[which])));
	assert.deepEqual(names, [
		'pickleball-planner-player (Tuesday crew)',
		'pickleball-planner-organiser (Tuesday crew)',
		'pickleball-planner-player (Weekend club)',
		'pickleball-planner-organiser (Weekend club)',
	]);
	// A group that is open doesn't change the super admin's
	await admin.post('groups/open', { id: 'first' });
	assert.equal(savedAs(await admin.code('grand-slam-champion')), 'pickleball-planner-super-admin');
});

test('test links use other names than the real app', () => {
	assert.equal(savedAs({ test: true, role: 'member', in: { name: '' } }), 'pickleball-planner-test-player');
});
