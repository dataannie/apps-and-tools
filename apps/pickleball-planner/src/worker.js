import { migrate } from './schema.js';
import { Oops, json, readBody } from './http.js';
import { addMember, changeCode, group, needOrganiser, removeMember, renameMember, setOrganiser } from './group.js';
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

/* A change made in the Group tab. Replies with everything that tab shows. */
const groupChange = change => async ({ db, env, request, who }) => {
	needOrganiser(who);
	await change({ db, env, who, body: await readBody(request) });
	// The change can affect the person making it, such as a new name
	const now = await signedIn(db, request);
	return json({ ...(await state(db, env, now)), ...(now?.role === 'organiser' && { group: await group(db, env) }) });
};

const ROUTES = {
	'GET /api/me': async ({ db, env, who }) => json(await state(db, env, who)),
	'POST /api/code': async ({ db, env, request }) => {
		const { who, cookie } = await enterCode(db, env, request, await readBody(request));
		return json(await state(db, env, who), 200, { 'Set-Cookie': cookie });
	},
	'POST /api/name': async ({ db, env, request, who }) => json(await state(db, env, await pickName(db, who, await readBody(request)))),
	'GET /api/group': async ({ db, env, who }) => {
		needOrganiser(who);
		return json({ ...(await state(db, env, who)), group: await group(db, env) });
	},
	'POST /api/members/add': groupChange(({ db, body }) => addMember(db, body.name)),
	'POST /api/members/rename': groupChange(({ db, body }) => renameMember(db, body)),
	'POST /api/members/organiser': groupChange(({ db, body }) => setOrganiser(db, body)),
	'POST /api/members/remove': groupChange(({ db, who, body }) => removeMember(db, who, body)),
	'POST /api/codes': groupChange(({ db, env, who, body }) => changeCode(db, env, who, body)),
};

export default {
	async fetch(request, env) {
		const { pathname, origin } = new URL(request.url);
		if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
		try {
			const route = Object.hasOwn(ROUTES, `${request.method} ${pathname}`) && ROUTES[`${request.method} ${pathname}`];
			if (!route) throw new Oops(404, 'Not found');
			// Only this app's own pages can make changes
			if (request.method !== 'GET' && request.headers.get('Origin') !== origin) throw new Oops(403, 'Not allowed');
			await prepare(env.DB);
			return await route({ db: env.DB, env, request, who: await signedIn(env.DB, request) });
		} catch (err) {
			if (err instanceof Oops) return json({ error: err.message }, err.status);
			console.error(err);
			return json({ error: 'Something went wrong' }, 500);
		}
	},
};
