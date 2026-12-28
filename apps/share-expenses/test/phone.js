import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';

export const SITE = 'https://example.com';
export const setup = () => ({ DB: fakeD1(), APP_ENV: 'live' });

/* A phone that keeps a token for each group it has joined */
export function phone(env, ip = '1.1.1.1') {
	const tokens = {};
	const send = async (method, path, body, headers = {}) => {
		const group = path.match(/^g\/([\w-]+)\//)?.[1];
		const res = await worker.fetch(new Request(`${SITE}/api/${path}`, {
			method,
			headers: { Origin: SITE, 'CF-Connecting-IP': ip, ...(tokens[group] && { Authorization: `Bearer ${tokens[group]}` }), ...headers },
			body: body && JSON.stringify(body),
		}), env);
		// status is the HTTP status. The group's own status is in body.status.
		const data = await res.json();
		return Object.defineProperty({ ...data, status: res.status }, 'body', { value: data });
	};
	const keep = r => {
		if (r.token) tokens[r.id] = r.token;
		return r;
	};
	// A call with a photo in it, or a photo coming back. Gives the raw Response.
	const bin = (method, path, body, headers = {}) => {
		const group = path.match(/^g\/([\w-]+)\//)?.[1];
		return worker.fetch(new Request(`${SITE}/api/${path}`, { method, headers: { Origin: SITE, 'CF-Connecting-IP': ip, ...(tokens[group] && { Authorization: `Bearer ${tokens[group]}` }), ...headers }, body }), env);
	};
	return {
		bin,
		get: path => send('GET', path),
		post: (path, body = {}) => send('POST', path, body),
		create: async (body = { name: 'Japan trip', currency: 'AUD', currencies: ['JPY', 'USD'], me: 'Jo' }) => keep(await send('POST', 'groups/create', body)),
		lookup: code => send('POST', 'groups/lookup', { code }),
		join: async body => keep(await send('POST', 'groups/join', body)),
		/* Calls inside a group */
		in: (id, name) => send('GET', `g/${id}/${name}`),
		do: (id, name, body = {}) => send('POST', `g/${id}/${name}`, body),
	};
}

/* A group with Jo as its organiser */
export async function group() {
	const env = setup(), jo = phone(env);
	const { id } = await jo.create();
	const { group } = await jo.in(id, 'state');
	return { env, jo, id, code: group.code };
}

/* Someone who joins with the group's code by adding their name */
export async function joined(env, code, name) {
	const p = phone(env, '2.2.2.2'), r = await p.join({ code, name });
	return Object.assign(p, { gid: r.id });
}
