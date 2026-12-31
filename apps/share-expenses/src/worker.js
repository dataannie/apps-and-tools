import { migrate } from './schema.js';
import { Oops, json, readBody } from './http.js';
import { enterCode, inviteCode, needMember, session, signInCheck } from './auth.js';
import { createGroup, groupState, refreshStatus, saveCurrencies, saveGroup } from './groups.js';
import { home } from './home.js';
import { deletePerson, me, people, pickName, renamePerson, restorePerson, setPersonOrganiser, signOut } from './people.js';
import { deleteExpense, saveExpense } from './expenses.js';
import { readBooks } from './books.js';
import { markSettled, undoSettled } from './settle.js';
import { rate } from './rates.js';
import { convertAll, linesOf, undoConversion } from './convert.js';
import { startDemo } from './demo.js';
import { deleteGroup, restoreGroup, setAllDone, setArchived, setDone } from './status.js';
import { addMember, leaveGroup, removeMember, renameMember, setOrganiser } from './members.js';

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

/* Routes that need no sign-in */
const OPEN = {
	'GET /api/config': ({ env }) => json({ test: env.APP_ENV !== 'live', demo: env.APP_ENV === 'test' }),
	'POST /api/app/code': async ({ db, env, request }) => json(await enterCode(db, env, request, await readBody(request))),
};

/* Routes for someone who has entered the app code, outside any one group */
const APP = {
	'GET /api/invite': ({ env, who }) => json(inviteCode(env, who)),
	'GET /api/me': async ({ db, who }) => json(await me(db, who)),
	// The same, with each group's status, for the home page
	'GET /api/home': async ({ db, who }) => json(await home(db, who)),
	'POST /api/app/name': async ({ db, who, request }) => json(await pickName(db, who, await readBody(request))),
	'POST /api/app/rename': async ({ db, who, request }) => json(await renamePerson(db, who, await readBody(request))),
	'POST /api/app/signout': async ({ db, who }) => json(await signOut(db, who)),
	'POST /api/groups/create': async ({ db, who, request }) => json(await createGroup(db, who, await readBody(request))),
	// The People page. All of these are for an admin.
	'GET /api/people': async ({ db, who }) => json(await people(db, who)),
	'POST /api/people/organiser': async ({ db, who, request }) => (await setPersonOrganiser(db, who, await readBody(request)), json(await people(db, who))),
	'POST /api/people/delete': async ({ db, who, request }) => {
		const r = await deletePerson(db, who, await readBody(request));
		return json({ ...r, ...(await people(db, who)) });
	},
	'POST /api/people/restore': async ({ db, who, request }) => (await restorePerson(db, who, await readBody(request)), json(await people(db, who))),
	// Sample data. It only runs when the app says it is a test version, so the live app can't load it.
	'POST /api/demo/start': async ({ db, env, who }) => json(await startDemo(db, env, who)),
};

/* A change any member can make, then the group as it now stands. The reply takes the person's own name and role from the group, so a change to them shows. */
const change = run => async ctx => {
	await run(ctx);
	return json(await groupState(ctx.db, ctx.groupId, ctx.who));
};
/* For changes that need the person to be listed in the group, which an admin who hasn't joined isn't */
const member = run => ctx => (needMember(ctx.who), run(ctx));
const body = run => ctx => ctx.read().then(b => run(ctx.db, ctx.groupId, ctx.who, b));

/* What the group has recorded so far, for changes that depend on it */
const books = async ctx => {
	const { expenses, settled, conversions } = await readBooks(ctx.db, ctx.groupId);
	return { expenses, settled, conversions, lines: linesOf(conversions) };
};

/* Routes inside a group, at /api/g/<group id>/<name> */
const INSIDE = {
	'GET rate': async ({ request }) => {
		const q = new URL(request.url).searchParams;
		return json(await rate(q.get('from'), q.get('to')));
	},
	// The sign-in check rides in the same trip as the group read
	'GET state': async ({ db, groupId, request }) => json(await groupState(db, groupId, null, await signInCheck(db, request, groupId))),
	'POST members/add': change(body(addMember)),
	'POST members/rename': change(body(renameMember)),
	'POST members/organiser': change(body(setOrganiser)),
	'POST members/remove': change(body(removeMember)),
	'POST members/leave': async ctx => (await leaveGroup(ctx.db, ctx.groupId, ctx.who), await refreshStatus(ctx.db, ctx.groupId), json({})),
	'POST status/done': change(member(body(setDone))),
	'POST status/done-all': change(async ctx => setAllDone(ctx.db, ctx.groupId, ctx.who)),
	'POST status/archive': change(body(setArchived)),
	'POST status/delete': change(async ctx => deleteGroup(ctx.db, ctx.groupId, ctx.who)),
	'POST status/restore': change(async ctx => restoreGroup(ctx.db, ctx.groupId, ctx.who)),
	'POST group/save': change(body(saveGroup)),
	'POST currencies/save': change(body(saveCurrencies)),
	'POST expenses/save': change(member(body(saveExpense))),
	'POST expenses/delete': change(body(deleteExpense)),
	'POST payments/settle': change(member(async ctx => markSettled(ctx.db, ctx.groupId, ctx.who, await ctx.read(), await books(ctx)))),
	'POST conversions/save': change(async ctx => convertAll(ctx.db, ctx.groupId, ctx.who, await ctx.read(), await books(ctx))),
	'POST conversions/undo': change(async ctx => undoConversion(ctx.db, ctx.groupId, ctx.who, await ctx.read(), await books(ctx))),
	'POST payments/undo': change(body(undoSettled)),
};

/* An archived group can only be unarchived or deleted, and people can still rename themselves */
const STILL_ALLOWED = ['status/archive', 'status/delete', 'members/rename'];
/* A deleted group can only be restored, by an admin */
const WHEN_DELETED = ['status/restore'];

const has = (table, key) => Object.hasOwn(table, key) && table[key];

export default {
	async fetch(request, env) {
		const { pathname, origin } = new URL(request.url);
		if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
		try {
			// Only this app's own pages can make changes
			if (request.method !== 'GET' && request.headers.get('Origin') !== origin) throw new Oops(403, 'Not allowed');
			const open = has(OPEN, `${request.method} ${pathname}`), app = has(APP, `${request.method} ${pathname}`);
			const inside = pathname.match(/^\/api\/g\/([\w-]+)\/(.+)$/);
			const route = open || app || (inside && has(INSIDE, `${request.method} ${inside[2]}`));
			if (!route) throw new Oops(404, 'Not found');
			// The page asks for the config first, and it needs no database, so it doesn't wait for the tables check
			if (`${request.method} ${pathname}` !== 'GET /api/config') await prepare(env.DB);
			if (open) return await open({ db: env.DB, env, request });
			if (app) return await app({ db: env.DB, env, request, who: await session(env.DB, request) });
			const ctx = { db: env.DB, env, request, groupId: inside[1], read: () => readBody(request) };
			if (request.method === 'GET' && inside[2] === 'state') return await route(ctx);
			// The sign-in check also says whether the group is archived, so a change needs no second look
			const { read, check } = await signInCheck(env.DB, request, ctx.groupId), row = await read.first();
			ctx.who = check(row);
			if (request.method === 'POST') {
				if (ctx.who.deleted && !WHEN_DELETED.includes(inside[2])) throw new Oops(409, 'This group was deleted. An admin can restore it.');
				if (!ctx.who.deleted && !STILL_ALLOWED.includes(inside[2]) && row.archived) throw new Oops(409, 'This group is archived. Unarchive it to change it.');
			}
			return await route(ctx);
		} catch (err) {
			if (err instanceof Oops) return json({ error: err.message }, err.status);
			console.error(err);
			return json({ error: 'Something went wrong' }, 500);
		}
	},
};
