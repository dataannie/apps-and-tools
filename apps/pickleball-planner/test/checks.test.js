import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate } from '../src/schema.js';
import { fakeD1 } from './d1.js';

/* Two groups, each with a player, a venue, a session and a vote */
async function two() {
	const db = fakeD1(), run = sql => db.prepare(sql).run();
	await migrate(db);
	await run("INSERT INTO play_groups (id, name) VALUES ('other', 'Other')");
	for (const [g, n] of [['first', 1], ['other', 2]]) {
		await run(`INSERT INTO members (id, name, group_id) VALUES ('m${n}', 'Sam', '${g}')`);
		await run(`INSERT INTO venues (id, name, address, rate_cents, notice_hours, group_id) VALUES ('v${n}', 'Hall', 'Street', 2500, 24, '${g}')`);
		await run(`INSERT INTO sessions (id, status, venue_id, starts_at, hours, courts, group_id) VALUES ('s${n}', 'on', 'v${n}', '2027-01-02T09:00', 2, 2, '${g}')`);
		await run(`INSERT INTO sessions (id, status, group_id) VALUES ('p${n}', 'vote', '${g}')`);
		await run(`INSERT INTO time_options (id, session_id, starts_at) VALUES ('t${n}', 'p${n}', '2027-01-09T09:00')`);
	}
	return run;
}
const hosted = (session, host, group) => `INSERT INTO hosted (id, session_id, starts_at, host_id, device, state, group_id) VALUES ('h', ${session}, '2027-01-02T09:00', '${host}', 'x', '{}', '${group}')`;

test('the database refuses rows that mix two groups', async () => {
	const run = await two();
	for (const [sql, why] of [
		["INSERT INTO members (id, name, group_id) VALUES ('x', 'Kim', 'gone')", /no such group/],
		["INSERT OR IGNORE INTO members (id, name, group_id) VALUES ('x', 'Kim', 'gone')", /no such group/],
		["INSERT INTO rsvps (id, session_id, member_id, status) VALUES ('r', 's1', 'm2', 'in')", /player is in another group/],
		["INSERT INTO votes (option_id, member_id, answer) VALUES ('t1', 'm2', 'yes')", /player is in another group/],
		["UPDATE sessions SET venue_id = 'v2' WHERE id = 's1'", /venue is in another group/],
		["INSERT INTO sessions (id, status, venue_id, group_id) VALUES ('x', 'vote', 'v2', 'first')", /venue is in another group/],
		["INSERT INTO time_options (id, session_id, starts_at, venue_id) VALUES ('x', 'p1', '2027-01-09T09:00', 'v2')", /venue is in another group/],
		["UPDATE time_options SET venue_id = 'v2' WHERE id = 't1'", /venue is in another group/],
		[hosted("'s2'", 'm1', 'first'), /session is in another group/],
		[hosted('NULL', 'm2', 'first'), /host is in another group/],
	]) await assert.rejects(run(sql), why, sql);
	await run(hosted("'s1'", 'm1', 'first'));
	await assert.rejects(run("UPDATE hosted SET host_id = 'm2'"), /host is in another group/);
});

test('the database refuses a session without its details, but not a vote', async () => {
	const run = await two(), why = /session needs a venue, time, hours and courts/;
	await assert.rejects(run("INSERT INTO sessions (id, status, venue_id, group_id) VALUES ('x', 'on', 'v1', 'first')"), why);
	await assert.rejects(run("UPDATE sessions SET status = 'on' WHERE id = 'p1'"), why);
	for (const column of ['venue_id', 'starts_at', 'hours', 'courts']) await assert.rejects(run(`UPDATE sessions SET ${column} = NULL WHERE id = 's1'`), why, column);
	await run("UPDATE sessions SET status = 'cancelled' WHERE id = 's1'");
});

test('rows within a group are accepted', async () => {
	const run = await two();
	await run("INSERT INTO rsvps (id, session_id, member_id, status) VALUES ('r', 's2', 'm2', 'in')");
	await run("INSERT INTO votes (option_id, member_id, answer) VALUES ('t2', 'm2', 'yes')");
	await run(hosted("'s2'", 'm2', 'other'));
});
