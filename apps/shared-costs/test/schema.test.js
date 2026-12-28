import test from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATIONS, migrate } from '../src/schema.js';
import { fakeD1 } from './d1.js';

test('migrating twice changes nothing the second time', async () => {
	const db = fakeD1();
	assert.equal(await migrate(db), MIGRATIONS.length);
	assert.equal(await migrate(db), MIGRATIONS.length);
});
