import test from 'node:test';
import assert from 'node:assert/strict';
import { group, join, phone, setup } from './phone.js';
import { at, day } from './session.js';
import { addPlayers, newRound } from '../public/rounds.js';

const ADMIN = 'grand-slam-champion';
const device = 'phone-that-is-hosting';
const all = env => ({ ...env, ADMIN_CODE: ADMIN });

/* Jo's group with everything in it, and a second group with Pat as its organiser and Lee as a player */
async function two() {
	const { env: base, jo } = await group(), env = all(base), sam = await join(env, 'Sam'), admin = phone(env, '9.9.9.9');
	await admin.code(ADMIN);
	const made = await admin.post('groups/create', { name: 'Riverside' }), { codes } = made.groups.find(g => g.id === made.saved);
	const pat = phone(env, '8.8.8.8'), lee = phone(env, '7.7.7.7');
	await pat.code(codes.organiser);
	await pat.name({ name: 'Pat' });
	await lee.code(codes.member);
	await lee.name({ name: 'Lee' });
	const { saved: venue } = await jo.post('venues/save', { name: 'Example Hall', address: '1 Sample St', rate: 25, notice: 36 });
	await jo.post('venues/save', { name: 'Other Hall', address: '2 Sample St', rate: 25, notice: 36 });
	const plan = { venue, start: day(10) + 'T09:00', hours: 2, courts: 2, limit: 1, rate: 25, by: day(7) };
	const { saved: session } = await jo.post('sessions/save', plan);
	await sam.post('rsvp', { session, answer: 'in' });
	const { saved: vote } = await jo.post('votes/save', { venue, times: [at(3), at(4)] });
	const { saved: live } = await jo.post('hosted/start', { session, device });
	const { state } = await jo.get(`hosted?id=${live}&device=${device}`);
	await jo.post('hosted/save', { id: live, device, state: newRound(addPlayers(state, ['Ana', 'Bo', 'Cy', 'Di'].map(name => ({ name }))), 1) });
	return { env, jo, sam, admin, pat, lee, codes, id: made.saved, venue, plan, session, vote, live };
}
const dump = async env => {
	const out = {};
	for (const t of ['members', 'venues', 'sessions', 'time_options', 'votes', 'rsvps', 'changes', 'hosted', 'hosted_scores', 'group_codes'])
		out[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results.filter(r => r.group_id === undefined || r.group_id === 'first');
	return out;
};

test('a group sees nothing from another one', async () => {
	const { jo, pat, lee, live, codes } = await two();
	for (const p of [pat, lee]) {
		const r = await p.me();
		assert.equal(r.in.name, 'Riverside');
		assert.deepEqual(r.members.map(m => m.name).sort(), ['Lee', 'Pat']);
		for (const what of ['sessions', 'votes', 'hosted']) assert.deepEqual(r[what], [], what);
		assert.doesNotMatch(JSON.stringify(r), /Jo|Sam|Example Hall|rally|volley-/);
	}
	assert.deepEqual((await pat.me()).venues, []);
	assert.deepEqual((await pat.get('group')).group.codes, codes);
	assert.equal((await jo.get('stats')).stats.sessions, 1);
	assert.equal((await pat.get('stats')).stats.sessions, 0);
	assert.equal((await pat.get('stats?session=' + live)).status, 404);
	assert.deepEqual((await pat.get('stats/mine')).stats, { mine: [], players: [] });
});

test('nothing in another group can be read or changed, even with its ids', async () => {
	const x = await two(), { env, jo, sam, pat, lee, session, vote, live, venue, plan } = x;
	const [s] = (await jo.me()).sessions, [v] = (await jo.me()).votes, jos = (await jo.me()).me.id;
	const [time] = v.times, state = (await jo.get(`hosted?id=${live}&device=${device}`)).state, rsvp = s.players[0].rsvp, pending = s.pending[0].rsvp;
	const before = await dump(env);
	const tries = [
		['members/rename', { id: sam.id, name: 'Hacked' }], ['members/remove', { id: sam.id }], ['members/remove', { id: jos }],
		['members/organiser', { id: sam.id, organiser: true }], ['members/organiser', { id: jos, organiser: false }],
		['sessions/save', { ...plan, id: session }], ['sessions/save', { ...plan }], ['sessions/save', { ...plan, id: vote, time: time.id }],
		['rsvp', { session, answer: 'in' }], ['players/add', { session, name: 'Extra' }], ['players/add', { session, member: sam.id }],
		['players/remove', { rsvp }], ['players/approve', { rsvp: pending }], ['players/waive', { rsvp, waive: true }],
		['sessions/cancel', { session }], ['sessions/restore', { session }], ['sessions/delete', { session }],
		['sessions/finalise', { session, finalised: true }], ['sessions/paid', { session, member: sam.id, paid: true }],
		['votes/save', { id: vote, times: [at(5), at(6)] }], ['votes/save', { venue, times: [at(5), at(6)] }], ['votes/cancel', { vote }], ['votes/answer', { time: time.id, answer: 'yes' }],
		['venues/save', { id: venue, name: 'X', address: 'Y', rate: 1, notice: 1 }], ['venues/archive', { id: venue }],
		['hosted/start', { session, device }], ['hosted/save', { id: live, device, state }], ['hosted/take', { id: live, device }], ['hosted/delete', { id: live }],
		['hosted/score', { id: live, round: 0, court: 'c1', game: 0, a: [], b: [], score: [11, 2] }],
		['name', { id: sam.id }],
	];
	for (const [path, body] of tries) for (const p of [pat, lee]) assert.ok((await p.post(path, body)).status >= 400, path);
	for (const path of [`hosted?id=${live}&device=${device}`, `hosted/scores?id=${live}&device=${device}`, `calendar?session=${session}`, `stats/mine?player=${sam.id}`]) assert.ok((await pat.get(path)).status >= 400, path);
	assert.deepEqual(await dump(env), before);
});

test('a group with sessions and venues of its own still cannot reach another one', async () => {
	const { env, jo, sam, pat, session, venue, plan } = await two(), own = [];
	for (const name of ['One', 'Two', 'Three']) own.push((await pat.post('venues/save', { name, address: 'Z', rate: 1, notice: 1 })).saved);
	const { saved: off } = await jo.post('sessions/save', plan), { saved: done } = await jo.post('sessions/save', plan);
	await jo.post('sessions/cancel', { session: off });
	await env.DB.prepare('UPDATE sessions SET rsvp_by = ? WHERE id = ?').bind(day(-1), done).run();
	const { saved: paid } = await jo.post('sessions/save', plan), { me } = await jo.me();
	await env.DB.prepare('UPDATE sessions SET finalised = 1 WHERE id = ?').bind(paid).run();
	const before = await dump(env);
	for (const [path, body] of [
		['sessions/save', { ...plan, id: session, venue: own[0] }], ['venues/archive', { id: venue }], ['sessions/restore', { session: off }],
		['sessions/finalise', { session: done, finalised: true }], ['sessions/finalise', { session: paid, finalised: false }], ['sessions/paid', { session: paid, member: me.id, paid: true }],
	]) assert.ok((await pat.post(path, body)).status >= 400, path);
	assert.deepEqual(await dump(env), before);
	assert.ok(sam);
});

test("a group's own session cannot use another group's venue, player or skill levels", async () => {
	const { env, pat, sam, plan, venue } = await two();
	const { saved: own } = await pat.post('venues/save', { name: 'Own', address: 'Z', rate: 1, notice: 1 }), { saved: session } = await pat.post('sessions/save', { ...plan, venue: own });
	assert.equal((await pat.post('sessions/save', { ...plan, id: session })).status, 400);
	assert.equal((await pat.post('players/add', { session, member: sam.id })).status, 404);
	assert.equal((await pat.post('venues/archive', { id: own })).status, 409);
	const { saved: id } = await pat.post('hosted/start', { session, device }), { state } = await pat.get(`hosted?id=${id}&device=${device}`);
	state.players.push({ ...state.players[0], id: 'px', member: sam.id, level: 3, rank: 1 });
	assert.equal((await pat.post('hosted/save', { id, device, state })).saved, true);
	const row = await env.DB.prepare('SELECT level, rank FROM members WHERE id = ?').bind(sam.id).first();
	assert.deepEqual({ ...row }, { level: null, rank: null });
	assert.ok(venue);
});

test('a change of code or organiser leaves other groups alone', async () => {
	const { jo, sam, pat, lee, codes } = await two();
	await pat.post('codes', { which: 'member' });
	await pat.post('codes', { which: 'organiser' });
	assert.equal((await lee.me()).role, '');
	assert.equal((await sam.me()).me.name, 'Sam');
	assert.deepEqual((await jo.get('group')).group.codes, { member: 'rally', organiser: 'volley' });
	assert.equal((await lee.code(codes.member)).status, 403);
	// Jo's group having an organiser doesn't count for this one
	assert.equal((await pat.post('members/organiser', { id: (await pat.me()).me.id, organiser: false })).status, 409);
});

test('two groups can each have a player with the same name', async () => {
	const { pat } = await two();
	assert.equal((await pat.post('members/add', { name: 'Sam' })).status, 200);
	assert.equal((await pat.post('members/add', { name: 'sam' })).status, 409);
});

test("a new group's first organiser can share a name with someone in another group", async () => {
	const { env, admin, sam, jo } = await two(), r = await admin.post('groups/create', { name: 'Third' }), p = phone(env, '4.4.4.4');
	await p.code(r.groups[2].codes.organiser);
	const { me } = await p.name({ name: 'Sam' });
	assert.equal(me.name, 'Sam');
	assert.notEqual(me.id, sam.id);
	assert.deepEqual((await p.get('group')).group.members.map(m => m.id), [me.id]);
	assert.equal((await jo.get('group')).group.members.find(m => m.id === sam.id).organiser, false);
});

test('only the super admin can see or change groups', async () => {
	const { env, jo, sam, id } = await two(), out = phone(env);
	for (const [p, status] of [[jo, 403], [sam, 403], [out, 401]]) {
		assert.equal((await p.get('groups')).status, status);
		for (const path of ['create', 'rename', 'open', 'archive', 'restore', 'delete']) assert.equal((await p.post('groups/' + path, { id, name: 'X' })).status, status, path);
		assert.equal((await p.me()).groups, undefined);
	}
});

test('the super admin sees every group and its codes, and starts with none open', async () => {
	const { env, codes, id } = await two(), p = phone(env, '6.6.6.6'), r = await p.code('Grand Slam  CHAMPION');
	assert.equal(r.admin, true);
	assert.equal(r.me, null);
	assert.deepEqual(r.groups, [
		{ id: 'first', name: '', archived: false, players: 2, organisers: 1, codes: { member: 'rally', organiser: 'volley' } },
		{ id, name: 'Riverside', archived: false, players: 2, organisers: 1, codes },
	]);
	assert.equal((await p.me()).groups.length, 2);
	for (const path of ['group', 'stats']) assert.equal((await p.get(path)).status, 403);
	assert.ok((await p.name({ name: 'Pat' })).status >= 400);
});

test('group names are checked', async () => {
	const { admin, id } = await two();
	for (const name of ['', '  ', 'x'.repeat(41), 'RIVERSIDE', 5]) assert.ok((await admin.post('groups/create', { name })).status >= 400, name);
	assert.equal((await admin.post('groups/rename', { id: 'first', name: 'riverside' })).status, 409);
	assert.equal((await admin.post('groups/rename', { id, name: ' River  side ' })).groups[1].name, 'River side');
	assert.equal((await admin.post('groups/rename', { id: 'nope', name: 'X' })).status, 404);
	assert.equal((await admin.post('groups/open', { id: 'nope' })).status, 404);
});

test('the super admin runs a group without being one of its players', async () => {
	const { admin, plan, id, pat } = await two();
	const r = await admin.post('groups/open', { id });
	assert.equal(r.in.name, 'Riverside');
	assert.equal(r.me.outside, true);
	assert.deepEqual(r.members.map(m => m.name).sort(), ['Lee', 'Pat']);
	const { saved: venue } = await admin.post('venues/save', { name: 'New Hall', address: 'Z', rate: 1, notice: 1 }), { saved: session } = await admin.post('sessions/save', { ...plan, venue });
	const [s] = (await pat.me()).sessions;
	assert.deepEqual(s.players, []);
	assert.deepEqual(s.changes, ['Super admin created the session']);
	assert.equal((await admin.post('rsvp', { session, answer: 'in' })).error, 'Pick a player name first');
	const { saved: vote, votes } = await admin.post('votes/save', { times: [at(3), at(4)] });
	assert.ok(vote);
	assert.equal((await admin.post('votes/answer', { time: votes[0].times[0].id, answer: 'yes' })).status, 409);
	await admin.post('hosted/start', { session, device });
	assert.equal((await pat.me()).hosted[0].host, 'Super admin');
	assert.deepEqual((await pat.get('group')).group.members.map(m => m.name).sort(), ['Lee', 'Pat']);
	assert.equal((await admin.get('group')).status, 200);
	assert.equal((await admin.get('stats/mine')).status, 200);
});

test('the super admin goes by their own name, including where they already host', async () => {
	const { env, admin, id, plan, pat } = await two();
	await admin.post('groups/open', { id });
	const { saved: venue } = await admin.post('venues/save', { name: 'New Hall', address: 'Z', rate: 1, notice: 1 }), { saved: session } = await admin.post('sessions/save', { ...plan, venue });
	await admin.post('hosted/start', { session, device });
	env.ADMIN_NAME = 'Annie';
	const { me, members } = await admin.post('groups/open', { id });
	assert.deepEqual([me.name, me.outside, members.length], ['Annie', true, 2]);
	assert.equal((await pat.me()).hosted[0].host, 'Annie');
	// A player can still have the same name
	assert.equal((await pat.post('members/add', { name: 'Annie' })).status, 200);
	assert.equal((await admin.me()).me.outside, true);
});

test('the super admin keeps the name picked in each group', async () => {
	const { env, id, lee, jo } = await two(), admin = phone(env, '6.6.6.6');
	await admin.code('volley');
	await admin.name({ id: (await jo.me()).me.id });
	let r = await admin.code(ADMIN);
	assert.equal(r.me.name, 'Jo');
	assert.equal(r.in.id, 'first');
	r = await admin.post('groups/open', { id });
	assert.equal(r.me.outside, true);
	r = await admin.name({ id: (await lee.me()).me.id });
	assert.equal(r.me.name, 'Lee');
	assert.equal(r.role, 'organiser');
	assert.equal((await admin.me()).role, 'organiser');
	assert.equal((await admin.post('groups/open', { id: 'first' })).me.name, 'Jo');
	assert.equal((await admin.post('groups/open', { id })).me.name, 'Lee');
});

test('new codes do not sign the super admin out', async () => {
	const { admin, pat, id } = await two();
	await admin.post('groups/open', { id });
	await pat.post('codes', { which: 'organiser' });
	assert.equal((await admin.me()).admin, true);
	await admin.post('codes', { which: 'organiser' });
	assert.equal((await pat.me()).role, '');
});

test('changing the super admin code signs out phones that used the old one', async () => {
	const { env, admin } = await two();
	env.ADMIN_CODE = 'another-long-code';
	assert.deepEqual(await admin.me().then(r => [r.role, r.admin, r.groups]), ['', undefined, undefined]);
	assert.equal((await admin.code(ADMIN)).status, 403);
	assert.equal((await admin.code('another-long-code')).admin, true);
	delete env.ADMIN_CODE;
	assert.equal((await admin.me()).role, '');
});

test('without a super admin code of 12 characters, there is no super admin', async () => {
	for (const ADMIN_CODE of [undefined, '', 'short']) {
		const env = { ...setup(), ADMIN_CODE };
		for (const code of [ADMIN_CODE, '', undefined]) assert.equal((await phone(env, '5.5.5.5').code(code)).status, 403);
	}
});

test("a group's own code never opens the Groups page", async () => {
	const env = { ...setup(), ORGANISER_CODE: 'same-long-code', ADMIN_CODE: 'same-long-code' }, r = await phone(env).code('same-long-code');
	assert.equal(r.role, 'organiser');
	assert.equal(r.admin, undefined);
});

test('entering a group code afterwards leaves the super admin role', async () => {
	const { admin } = await two(), r = await admin.code('rally');
	assert.equal(r.admin, undefined);
	assert.equal((await admin.get('groups')).status, 403);
});

test('a page showing one group cannot change another opened since', async () => {
	const { admin, id } = await two();
	await admin.post('groups/open', { id });
	assert.equal((await admin.send('POST', '/api/members/add', { name: 'Kim' }, { 'X-Group': 'first' })).status, 412);
	assert.equal((await admin.send('POST', '/api/members/add', { name: 'Kim' }, { 'X-Group': id })).status, 200);
	assert.equal((await admin.send('POST', '/api/groups/open', { id: 'first' }, { 'X-Group': id })).status, 200);
});

/* Every row in the database, apart from sign-ins that come and go */
const everything = async (env, group) => {
	const out = {};
	for (const t of ['play_groups', 'members', 'venues', 'sessions', 'time_options', 'votes', 'rsvps', 'changes', 'hosted', 'hosted_scores', 'group_codes', 'sign_ins', 'admin_names'])
		out[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results.filter(r => !group || (t === 'play_groups' ? r.id : r.group_id) === group);
	return out;
};

test('an archived group is closed to its players until it is restored', async () => {
	const { env, jo, admin, pat, lee, codes, id } = await two(), before = await everything(env, id);
	const { groups } = await admin.post('groups/archive', { id });
	assert.deepEqual(groups[1], { id, name: 'Riverside', archived: true, players: 2, organisers: 1, codes: {} });
	for (const p of [pat, lee]) {
		const r = await p.me();
		assert.deepEqual([r.role, r.me, r.in, r.members], ['', null, undefined, undefined]);
	}
	assert.equal((await pat.post('members/add', { name: 'Kim' })).status, 401);
	assert.ok((await lee.post('votes/answer', { time: 'x', answer: 'yes' })).status >= 400);
	for (const code of Object.values(codes)) assert.equal((await phone(env, '3.3.3.3').code(code)).error, 'This group is archived');
	assert.equal((await admin.post('groups/open', { id })).status, 404);
	assert.equal((await jo.me()).me.name, 'Jo');
	assert.equal((await admin.post('groups/restore', { id })).groups[1].archived, false);
	assert.deepEqual(await everything(env, id), before);
	assert.equal((await pat.me()).me.name, 'Pat');
	assert.equal((await lee.me()).me.name, 'Lee');
	assert.equal((await phone(env, '3.3.3.3').code(codes.member)).status, 200);
});

test("entering an archived group's code never starts a wait", async () => {
	const { env, admin, codes, id } = await two(), p = phone(env, '3.3.3.3');
	await admin.post('groups/archive', { id });
	for (let i = 0; i < 8; i++) assert.equal((await p.code(codes.member)).error, 'This group is archived');
	assert.equal((await p.code('rally')).status, 200);
});

test('archiving the open group goes back to the Groups page, and keeps the name picked there', async () => {
	const { admin, lee, id } = await two();
	await admin.post('groups/open', { id });
	await admin.name({ id: (await lee.me()).me.id });
	const r = await admin.post('groups/archive', { id });
	assert.deepEqual([r.admin, r.me, r.in, r.groups.length], [true, null, undefined, 2]);
	assert.equal((await admin.me()).groups.length, 2);
	await admin.post('groups/restore', { id });
	assert.equal((await admin.post('groups/open', { id })).me.name, 'Lee');
});

test('only an archived group can be deleted, and only with its name', async () => {
	const { env, admin, id } = await two(), before = await everything(env, id);
	assert.equal((await admin.post('groups/delete', { id, name: 'Riverside' })).status, 409);
	await admin.post('groups/archive', { id });
	for (const name of ['', 'River', undefined, 5]) assert.equal((await admin.post('groups/delete', { id, name })).status, 400);
	await admin.post('groups/restore', { id });
	assert.deepEqual(await everything(env, id), before);
	for (const path of ['archive', 'restore', 'delete']) assert.equal((await admin.post('groups/' + path, { id: 'nope', name: 'x' })).status, 404, path);
});

test('deleting a group removes all of it and nothing else', async () => {
	const { env, jo, sam, admin, pat, codes, id } = await two();
	await admin.post('groups/rename', { id: 'first', name: 'Tuesday Dinkers' });
	const { id: other } = (await jo.get('group')).group.members.find(m => m.name === 'Sam');
	await env.DB.prepare("INSERT INTO hosted_scores (id, hosted_id, round, court, game, result) SELECT 'x1', id, 0, 'c1', 0, '{}' FROM hosted").run();
	const [vote] = (await jo.me()).votes;
	await sam.post('votes/answer', { time: vote.times[0].id, answer: 'yes' });
	await admin.post('groups/open', { id: 'first' });
	await admin.name({ id: other });
	const kept = await everything(env, id);
	await admin.post('groups/archive', { id: 'first' });
	const r = await admin.post('groups/delete', { id: 'first', name: ' tuesday  DINKERS ' });
	assert.deepEqual(r.groups.map(g => g.name), ['Riverside']);
	const left = await everything(env);
	for (const t of ['time_options', 'votes', 'rsvps', 'changes', 'hosted', 'hosted_scores', 'sessions', 'admin_names']) assert.deepEqual(left[t], [], t);
	for (const t of ['play_groups', 'members', 'venues', 'group_codes']) assert.deepEqual(left[t], kept[t], t);
	assert.deepEqual(left.sign_ins.filter(s => !s.admin), kept.sign_ins);
	assert.equal((await jo.me()).role, '');
	// The first group's codes are hosting secrets too, and they don't bring it back
	assert.equal((await phone(env, '3.3.3.3').code('rally')).error, "That code doesn't match");
	assert.equal((await phone(env, '3.3.3.3').code(codes.organiser)).status, 200);
	assert.equal((await pat.me()).me.name, 'Pat');
	assert.equal((await phone(env, '5.5.5.5').code(ADMIN)).groups.length, 1);
});

test('the last group can be deleted, and a new one made', async () => {
	const env = all(setup()), admin = phone(env);
	await admin.code(ADMIN);
	await admin.post('groups/archive', { id: 'first' });
	assert.deepEqual((await admin.post('groups/delete', { id: 'first', name: 'No name yet' })).groups, []);
	assert.equal((await admin.post('groups/create', { name: 'New' })).groups.length, 1);
});
