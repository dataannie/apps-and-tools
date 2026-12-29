import { migrate } from './schema.js';
import { Oops, json, readBody } from './http.js';
import { finalise, setPaid } from './costs.js';
import { add, changeCode, group, members, needOrganiser, removeMember, renameMember, setOrganiser } from './group.js';
import { addPlayer, approve, removePlayer, rsvp, waive } from './players.js';
import { address, suggest } from './places.js';
import { cancelSession, deleteSession, restoreSession, saveSession, sessions } from './sessions.js';
import { archiveVenue, saveVenue, venues } from './venues.js';
import { answer, cancelVote, saveVote, votes } from './votes.js';
import { calendarFile } from './event.js';
import { deleteHosted, hosted, look, newScores, saveHosted, sendScore, startHosting, takeOver } from './hosted.js';
import { now, today } from '../public/dates.js';
import { myStats, stats } from './stats.js';
import { tidy } from './tidy.js';
import { together } from './together.js';
import { archiveGroup, createGroup, deleteGroup, groups, needAdmin, openGroup, renameGroup, restoreGroup } from './groups.js';
import { enterCode, pickName, signedIn, state } from './auth.js';

/* Databases this copy of the server has already brought up to date */
const ready = new WeakMap();

function prepare(db) {
	if (!ready.has(db)) {
		const run = migrate(db);
		ready.set(db, run);
		run.catch(() => ready.delete(db));
	}
	return ready.get(db);
}

/* Tidy each database once a day, after the reply to the day's first request. If it fails, the day's requests still work. */
const tidied = new WeakMap();
async function tidyDaily(db) {
	if (tidied.get(db) === today()) return;
	tidied.set(db, today());
	await tidy(db).catch(console.error);
}

/* Everything the page shows, for the person asking. more has the reads for one tab, by the name the page knows them by.
   They are all asked for at once, so they take one trip to the database. */
async function all(db, env, who, more = {}) {
	const organiser = who?.role === 'organiser', parts = {
		...(who?.me && { members, sessions, votes, hosted }),
		...(who?.me && organiser && { venues }),
		...more,
	};
	const read = together(db), names = Object.keys(parts);
	const [reply, page, ...found] = await Promise.all([
		state(read, env, who),
		// With no group open, there is only the Groups page to show
		who?.admin && !who.group ? groups(db, env) : null,
		...names.map(name => parts[name](read, who)),
	]);
	names.forEach((name, i) => (reply[name] = found[i]));
	if (page) reply.groups = page;
	if (who?.me && organiser) reply.maps = !!env.GOOGLE_PLACES_KEY;
	return reply;
}

/* Only organisers see the Group tab's details, and only the requests that need them get them */
async function showGroup({ db, env, who }) {
	needOrganiser(who);
	return json(await all(db, env, who, { group }));
}

/* A change only organisers can make. saved is the id of what was added or changed, if there is one. */
const change = (run, inGroup) => async ({ db, env, request, who }) => {
	needOrganiser(who);
	const saved = await run({ db, env, who, body: await readBody(request) });
	// The change can affect the person making it, such as a new name
	const after = await signedIn(db, env, request);
	return inGroup && after?.role === 'organiser' ? showGroup({ db, env, who: after }) : json({ ...(await all(db, env, after)), saved });
};

/* A change only the super admin can make. Every one goes back to the Groups page, except opening a group. */
const manage = (run, page = true) => async ({ db, env, request, who }) => {
	needAdmin(who);
	const saved = await run(db, who, await readBody(request), env), after = await signedIn(db, env, request);
	const reply = await all(db, env, after);
	// With no group open, the reply already has the Groups page
	if (page) reply.groups ??= await groups(db, env);
	return json({ ...reply, saved });
};

/* Only organisers can search for venues */
const search = run => async ({ db, env, request, who }) => {
	needOrganiser(who);
	return json(await run(db, env, await readBody(request)));
};

/* A change any member can make */
const own = run => async ({ db, env, request, who }) => {
	const saved = await run(db, who, await readBody(request));
	return json({ ...(await all(db, env, who)), saved });
};

/* An iPhone opens this file as an entry to add to its calendar. Other devices download it. */
async function calendar({ db, request, who }) {
	if (!who?.me) throw new Oops(401, 'Enter the code first');
	const { origin, searchParams } = new URL(request.url), id = searchParams.get('session');
	const session = (await sessions(db, who)).find(s => s.id === id && !s.cancelled);
	if (!session) throw new Oops(404, 'That session is no longer listed');
	return new Response(calendarFile(session, `${origin}/#session-${id}`, now()), {
		headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="pickleball-${session.start.slice(0, 10)}.ics"`, 'Cache-Control': 'no-store' },
	});
}

/* The hosting phone sends the whole session after each change, so only what it needs comes back */
const hosting = run => async ({ db, request, who }) => {
	needOrganiser(who);
	return json(await run(db, who, await readBody(request)));
};

const ROUTES = {
	'GET /api/me': async ({ db, env, who }) => json(await all(db, env, who)),
	'GET /api/hosted': async ({ db, request, who }) => json(await look(db, who, Object.fromEntries(new URL(request.url).searchParams))),
	'GET /api/hosted/scores': async ({ db, request, who }) => {
		needOrganiser(who);
		return json(await newScores(db, who, Object.fromEntries(new URL(request.url).searchParams)));
	},
	'POST /api/hosted/score': async ({ db, request, who }) => json(await sendScore(db, who, await readBody(request))),
	'POST /api/hosted/start': change(({ db, who, body }) => startHosting(db, who, body)),
	'POST /api/hosted/save': hosting(saveHosted),
	'POST /api/hosted/take': hosting(takeOver),
	'POST /api/hosted/delete': change(({ db, who, body }) => deleteHosted(db, who, body)),
	'GET /api/calendar': calendar,
	'POST /api/code': async ({ db, env, request }) => {
		const { who, cookie } = await enterCode(db, env, request, await readBody(request));
		return json({ ...(await all(db, env, who)), ...(who.admin && { groups: await groups(db, env) }) }, 200, { 'Set-Cookie': cookie });
	},
	'POST /api/name': async ({ db, env, request, who }) => json(await all(db, env, await pickName(db, who, await readBody(request)))),
	'GET /api/group': showGroup,
	'GET /api/groups': async ({ db, env, who }) => {
		needAdmin(who);
		return json({ ...(await all(db, env, who)), groups: await groups(db, env) });
	},
	'POST /api/groups/create': manage((db, who, body) => createGroup(db, body)),
	'POST /api/groups/rename': manage((db, who, body) => renameGroup(db, body)),
	'POST /api/groups/archive': manage((db, who, body) => archiveGroup(db, body)),
	'POST /api/groups/restore': manage((db, who, body) => restoreGroup(db, body)),
	'POST /api/groups/delete': manage((db, who, body) => deleteGroup(db, body)),
	'POST /api/groups/open': manage(openGroup, false),
	'GET /api/stats': async ({ db, env, request, who }) => {
		needOrganiser(who);
		const session = new URL(request.url).searchParams.get('session') ?? '';
		return json(await all(db, env, who, { stats: read => stats(read, who, session) }));
	},
	'GET /api/stats/mine': async ({ db, env, request, who }) => {
		const player = new URL(request.url).searchParams.get('player') ?? '';
		return json(await all(db, env, who, { stats: read => myStats(read, who, player) }));
	},
	'POST /api/members/add': change(({ db, who, body }) => add(db, who, body), true),
	'POST /api/members/rename': change(({ db, who, body }) => renameMember(db, who, body), true),
	'POST /api/members/organiser': change(({ db, who, body }) => setOrganiser(db, who, body), true),
	'POST /api/members/remove': change(({ db, who, body }) => removeMember(db, who, body), true),
	'POST /api/codes': change(({ db, who, body }) => changeCode(db, who, body), true),
	'POST /api/sessions/save': change(({ db, who, body }) => saveSession(db, who, body)),
	'POST /api/rsvp': own(rsvp),
	'POST /api/players/add': own(addPlayer),
	'POST /api/players/remove': own(removePlayer),
	'POST /api/players/waive': change(({ db, who, body }) => waive(db, who, body)),
	'POST /api/players/approve': change(({ db, who, body }) => approve(db, who, body)),
	'POST /api/sessions/cancel': change(({ db, who, body }) => cancelSession(db, who, body)),
	'POST /api/sessions/restore': change(({ db, who, body }) => restoreSession(db, who, body)),
	'POST /api/sessions/delete': change(({ db, who, body }) => deleteSession(db, who, body)),
	'POST /api/sessions/finalise': change(({ db, who, body }) => finalise(db, who, body)),
	'POST /api/sessions/paid': change(({ db, who, body }) => setPaid(db, who, body)),
	'POST /api/votes/save': change(({ db, who, body }) => saveVote(db, who, body)),
	'POST /api/votes/cancel': change(({ db, who, body }) => cancelVote(db, who, body)),
	'POST /api/votes/answer': own(answer),
	'POST /api/venues/save': change(({ db, who, body }) => saveVenue(db, who, body)),
	'POST /api/places/suggest': search(async (...ask) => ({ places: await suggest(...ask) })),
	'POST /api/places/address': search(async (...ask) => ({ address: await address(...ask) })),
	'POST /api/venues/archive': change(({ db, who, body }) => archiveVenue(db, who, body)),
};

export default {
	async fetch(request, env, ctx) {
		const { pathname, origin } = new URL(request.url);
		if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
		try {
			const route = Object.hasOwn(ROUTES, `${request.method} ${pathname}`) && ROUTES[`${request.method} ${pathname}`];
			if (!route) throw new Oops(404, 'Not found');
			// Only this app's own pages can make changes
			if (request.method !== 'GET' && request.headers.get('Origin') !== origin) throw new Oops(403, 'Not allowed');
			await prepare(env.DB);
			const who = await signedIn(env.DB, env, request), page = request.headers.get('X-Group');
			// A page from before another group was opened would change the wrong one
			if (page && who?.group && page !== who.group && !/^\/api\/(code|me|groups(\/.*)?)$/.test(pathname)) throw new Oops(412, 'Another group is open now. Try again.');
			const reply = await route({ db: env.DB, env, request, who }), tidying = tidyDaily(env.DB);
			// The tests have no ctx
			ctx?.waitUntil(tidying);
			return reply;
		} catch (err) {
			if (err instanceof Oops) return json({ error: err.message }, err.status);
			console.error(err);
			return json({ error: 'Something went wrong' }, 500);
		}
	},
};
