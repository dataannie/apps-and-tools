import test from 'node:test';
import assert from 'node:assert/strict';
import { at, session } from './session.js';
import { together } from '../src/together.js';

/* Count the trips to a database. A batch is one trip, however many reads are in it. */
function count(db) {
	const { prepare, batch } = db, trips = { n: 0 };
	const counted = s => ({
		...s,
		bind: (...a) => counted(s.bind(...a)),
		...Object.fromEntries(['first', 'all', 'run'].map(how => [how, () => (trips.n++, s[how]())])),
	});
	db.prepare = sql => counted(prepare(sql));
	db.batch = list => (trips.n++, batch(list));
	return async ask => {
		trips.n = 0;
		const { status } = await ask();
		assert.equal(status, 200);
		return trips.n;
	};
}

test('every tab, and a hosted session, loads in two trips to the database', async () => {
	const { env, jo, members: [sam] } = await session(4, ['Sam']);
	await jo.post('votes/save', { times: [at(3), at(4)] });
	const { saved } = await jo.post('hosted/start', { device: 'device-aaaaaaaaaaaa' });
	const trips = count(env.DB);
	for (const path of ['me', 'group', 'stats', 'stats/mine']) assert.equal(await trips(() => jo.get(path)), 2, path);
	for (const path of ['me', 'stats/mine', `hosted?id=${saved}&device=x&version=`]) assert.equal(await trips(() => sam.get(path)), 2, path);
});

test('reads asked for together each get their own rows, or all fail', async () => {
	const { env: { DB } } = await session(4, ['Sam', 'Kat']), read = together(DB);
	const name = id => read.prepare('SELECT name FROM members WHERE name = ?').bind(id);
	const [sam, none, all] = await Promise.all([name('Sam').first(), name('Nobody').first(), read.prepare('SELECT name FROM members ORDER BY name').all()]);
	assert.equal(sam.name, 'Sam');
	assert.equal(none, null);
	assert.deepEqual(all.results.map(m => m.name), ['Jo', 'Kat', 'Sam']);
	const failed = await Promise.allSettled([name('Sam').first(), read.prepare('SELECT nothing FROM members').all()]);
	assert.deepEqual(failed.map(f => f.status), ['rejected', 'rejected']);
	assert.equal((await name('Kat').first()).name, 'Kat');
});
