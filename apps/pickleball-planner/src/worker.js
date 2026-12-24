import { migrate } from './schema.js';

const json = (body, status = 200) =>
	Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });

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

export default {
	async fetch(request, env) {
		const { pathname } = new URL(request.url);
		if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
		try {
			await prepare(env.DB);
			if (pathname === '/api/status' && request.method === 'GET') return json({ test: env.APP_ENV !== 'live' });
			return json({ error: 'Not found' }, 404);
		} catch (err) {
			console.error(err);
			return json({ error: 'Something went wrong' }, 500);
		}
	},
};
