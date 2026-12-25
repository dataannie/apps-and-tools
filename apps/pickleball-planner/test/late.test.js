import test from 'node:test';
import assert from 'node:assert/strict';
import { day, session, guest } from './session.js';

const add = (p, id, body) => p.post('players/add', { session: id, ...body });

/* A session whose RSVPs have closed, with everyone in up to the limit */
async function closed(limit, people) {
	const s = await session(limit, people);
	for (const m of s.members) await s.say(m, 'in');
	await s.close();
	return s;
}

test('dropping out by the RSVP-by date owes nothing', async () => {
	const { env, members: [sam], say, now } = await session(4, ['Sam']);
	await say(sam, 'in');
	await env.DB.prepare('UPDATE sessions SET rsvp_by = ?').bind(day(0)).run();
	await say(sam, 'out');
	const r = await now();
	assert.deepEqual([r.late, r.out], [[], ['Sam']]);
});

test('dropping out later owes a share while the spot stays empty', async () => {
	const { members: [sam], say, now } = await closed(4, ['Sam', 'Kat']);
	await say(sam, 'out');
	const r = await now();
	assert.deepEqual([r.late, r.out, r.in], [[['Sam', '']], [], ['Kat']]);
});

test('when the spot is filled the replacement pays, one for one', async () => {
	const { id, members: [a, b, c], say, now } = await closed(4, ['A', 'B', 'C']);
	await say(b, 'out');
	await say(a, 'out');
	await add(c, id, { name: 'D' });
	assert.deepEqual((await now()).late, [['A', 'filled'], ['B', '']]);
	await add(c, id, { name: 'E' });
	assert.deepEqual((await now()).late, [['A', 'filled'], ['B', 'filled']]);
});

test('approving a pending player fills the spot', async () => {
	const { jo, members: [a, b], say, now } = await closed(1, ['A', 'B']);
	await say(a, 'out');
	assert.deepEqual((await now()).late, [['A', '']]);
	await jo.post('players/approve', { rsvp: (await now()).s.pending[0].rsvp });
	const r = await now();
	assert.deepEqual([r.in, r.late], [['B'], [['A', 'filled']]]);
	// The replacement owes if they drop out too
	await say(b, 'out');
	assert.deepEqual((await now()).late, [['A', 'filled'], ['B', '']]);
});

test('coming back takes the same spot, and lets nobody else off', async () => {
	const { members: [a, b], say, now } = await closed(4, ['A', 'B', 'C']);
	await say(a, 'out');
	await say(b, 'out');
	await say(b, 'in');
	const r = await now();
	assert.deepEqual([r.in, r.late], [['C', 'B'], [['A', '']]]);
});

test("going through Pending doesn't clear a late charge", async () => {
	const { jo, members: [a], say, now } = await closed(1, ['A', 'B']);
	await say(a, 'out');
	await say(a, 'in');
	let r = await now();
	assert.deepEqual([r.pending, r.late], [['B', 'A'], [['A', '']]]);
	await say(a, 'out');
	r = await now();
	assert.deepEqual([r.pending, r.late, r.out], [['B'], [['A', '']], []]);
	// Back to Pending, then approved into their own spot
	await say(a, 'in');
	await jo.post('players/approve', { rsvp: (await now()).s.pending.find(p => p.name === 'A').rsvp });
	r = await now();
	assert.deepEqual([r.in, r.late], [['A'], []]);
});

test("clearing In late is dropping out late, and clearing again doesn't remove the charge", async () => {
	const { members: [a, b], say, now } = await closed(1, ['A', 'B']);
	await say(a, '');
	assert.deepEqual((await now()).late, [['A', '']]);
	assert.equal((await now()).s.changes[0], 'A is out');
	await say(a, '');
	assert.deepEqual((await now()).late, [['A', '']]);
	// Someone who was only pending owes nothing
	await say(b, '');
	const r = await now();
	assert.deepEqual([r.pending, r.out, r.late], [[], [], [['A', '']]]);
});

test('a pending player who gives up owes nothing', async () => {
	const { members: [, b], say, now } = await closed(1, ['A', 'B']);
	await say(b, 'out');
	const r = await now();
	assert.deepEqual([r.late, r.out], [[], ['B']]);
});

test('a guest who leaves late with their host is a second late dropout', async () => {
	const { id, members: [sam], say, now } = await session(4, ['Sam']).then(async s => {
		await s.say(s.members[0], 'in');
		await guest(s.env, s.id, s.members[0]);
		await s.close();
		return s;
	});
	assert.ok(id);
	await say(sam, 'out');
	assert.deepEqual((await now()).s.late.map(p => [p.name, p.guest, p.released]), [['Sam', false, ''], ['Sam', true, '']]);
});

test('organisers can waive a charge and undo it', async () => {
	const { jo, members: [sam], say, now } = await closed(4, ['Sam']);
	await say(sam, 'out');
	const { rsvp } = (await now()).s.late[0];
	assert.equal((await sam.post('players/waive', { rsvp, waive: true })).status, 403);
	await jo.post('players/waive', { rsvp, waive: true });
	assert.deepEqual((await now()).late, [['Sam', 'waived']]);
	assert.equal((await jo.post('players/waive', { rsvp, waive: true })).status, 409);
	await jo.post('players/waive', { rsvp, waive: false });
	assert.deepEqual((await now()).late, [['Sam', '']]);
	assert.equal((await now()).s.changes[0], "Jo restored Sam's charge");
});

test('cutting a court lets off the late dropouts the organiser confirms', async () => {
	const { env, id, jo, plan, members: [a, b, c], say, now } = await closed(12, ['A', 'B', 'C']);
	await say(a, 'out');
	await say(b, 'out');
	const by = (await env.DB.prepare('SELECT rsvp_by FROM sessions').first()).rsvp_by, { s } = await now();
	const save = more => jo.post('sessions/save', { ...plan, id, by, limit: 12, ...more });
	// Only a cut lets anyone off, and never someone who is playing
	await save({ courts: 2, release: s.late.map(p => p.rsvp) });
	assert.deepEqual((await now()).late, [['A', ''], ['B', '']]);
	assert.equal((await save({ courts: 1, release: [s.late[0].rsvp, s.players[0].rsvp] })).status, 200);
	assert.deepEqual((await now()).late, [['A', 'court'], ['B', '']]);
	await say(c, 'out');
	assert.deepEqual((await now()).late, [['A', 'court'], ['B', ''], ['C', '']]);
});

test('without an RSVP date nobody is late, and the cost can be finalised after the session', async () => {
	const { env, id, jo, plan, members: [sam], say, now } = await session(4, ['Sam', 'Kat']);
	for (const by of ['', null, undefined]) assert.equal((await jo.post('sessions/save', { ...plan, id, by })).sessions[0].by, '');
	assert.equal((await jo.post('sessions/save', { ...plan, id, by: 'soon' })).status, 400);
	await say(sam, 'in');
	await say(sam, 'out');
	assert.deepEqual((await now()).late, []);
	await say(sam, 'in');
	assert.equal((await jo.post('sessions/finalise', { session: id, finalised: true })).error, 'Finalise after the session');
	await env.DB.prepare('UPDATE sessions SET starts_at = ?').bind(day(-1) + 'T09:00').run();
	assert.equal((await jo.post('sessions/finalise', { session: id, finalised: true })).sessions[0].finalised, true);
});
