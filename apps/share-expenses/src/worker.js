import { migrate } from './schema.js';
import { Oops, json, readBody } from './http.js';
import { signedIn } from './auth.js';
import { createGroup, groupState, join, lookup, saveCurrencies } from './groups.js';
import { deleteExpense, saveExpense } from './expenses.js';
import { dropReceipt, getReceipt, putReceipt, removeReceipt } from './receipts.js';
import { listExpenses } from './expenses.js';
import { listSettled, markSettled, undoSettled } from './settle.js';
import { rate } from './rates.js';
import { startDemo } from './demo.js';
import { mustBeOpen, setArchived, setDone } from './status.js';
import { addMember, removeMember, renameMember, setOrganiser } from './members.js';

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
	'GET /api/config': ({ env }) => json({ test: env.APP_ENV !== 'live', demo: env.APP_ENV === 'test', receipts: !!env.RECEIPTS }),
	// Sample data. It only runs when the app says it is a test version, so the live app can't load it.
	'POST /api/demo/start': async ({ db, env, request }) => json(await startDemo(db, env, await readBody(request))),
	'POST /api/groups/create': async ({ db, request }) => json(await createGroup(db, await readBody(request))),
	'POST /api/groups/lookup': async ({ db, request }) => json(await lookup(db, request, await readBody(request))),
	'POST /api/groups/join': async ({ db, request }) => json(await join(db, request, await readBody(request))),
};

/* A change any member can make, then the group as it now stands */
const change = run => async ctx => {
	await run(ctx);
	// The change can affect the person making it, such as a new name
	return json(await groupState(ctx.db, ctx.groupId, await signedIn(ctx.db, ctx.request, ctx.groupId)));
};
const body = run => ctx => ctx.read().then(b => run(ctx.db, ctx.groupId, ctx.who, b));

/* Routes inside a group, at /api/g/<group id>/<name> */
const INSIDE = {
	'GET rate': async ({ request }) => {
		const q = new URL(request.url).searchParams;
		return json(await rate(q.get('from'), q.get('to')));
	},
	'GET state': async ({ db, groupId, who }) => json(await groupState(db, groupId, who)),
	'POST members/add': change(body(addMember)),
	'POST members/rename': change(body(renameMember)),
	'POST members/organiser': change(body(setOrganiser)),
	'POST members/remove': change(body(removeMember)),
	'POST status/done': change(body(setDone)),
	'POST status/archive': change(body(setArchived)),
	'POST currencies/save': change(body(saveCurrencies)),
	'POST expenses/save': change(body(saveExpense)),
	'POST expenses/delete': change(async ctx => {
		const b = await ctx.read();
		await deleteExpense(ctx.db, ctx.groupId, ctx.who, b);
		await dropReceipt(ctx.env, ctx.groupId, b.id);
	}),
	'GET expenses/receipt': getReceipt,
	'PUT expenses/receipt': change(putReceipt),
	'DELETE expenses/receipt': change(removeReceipt),
	'POST payments/settle': change(async ctx => markSettled(ctx.db, ctx.groupId, ctx.who, await ctx.read(), { expenses: await listExpenses(ctx.db, ctx.groupId), settled: await listSettled(ctx.db, ctx.groupId) })),
	'POST payments/undo': change(body(undoSettled)),
};

/* An archived group can only be unarchived, and people can still rename themselves */
const STILL_ALLOWED = ['status/archive', 'members/rename'];

const has = (table, key) => Object.hasOwn(table, key) && table[key];

export default {
	async fetch(request, env) {
		const { pathname, origin } = new URL(request.url);
		if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
		try {
			// Only this app's own pages can make changes
			if (request.method !== 'GET' && request.headers.get('Origin') !== origin) throw new Oops(403, 'Not allowed');
			const open = has(OPEN, `${request.method} ${pathname}`);
			const inside = pathname.match(/^\/api\/g\/([\w-]+)\/(.+)$/);
			const route = open || (inside && has(INSIDE, `${request.method} ${inside[2]}`));
			if (!route) throw new Oops(404, 'Not found');
			await prepare(env.DB);
			if (open) return await open({ db: env.DB, env, request });
			const ctx = { db: env.DB, env, request, groupId: inside[1], read: () => readBody(request) };
			ctx.who = await signedIn(env.DB, request, ctx.groupId);
			if (request.method !== 'GET' && !STILL_ALLOWED.includes(inside[2])) await mustBeOpen(env.DB, ctx.groupId);
			return await route(ctx);
		} catch (err) {
			if (err instanceof Oops) return json({ error: err.message }, err.status);
			console.error(err);
			return json({ error: 'Something went wrong' }, 500);
		}
	},
};
