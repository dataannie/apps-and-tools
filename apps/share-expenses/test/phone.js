import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';

export const SITE = 'https://example.com';
export const APP_CODE = 'dink-paddle', ADMIN_CODE = 'smash-kitchen';
export const setup = () => ({ DB: fakeD1(), APP_ENV: 'live', APP_CODE, ADMIN_CODE });

/* A phone that keeps the token it got from the app code */
export function phone(env, ip = '1.1.1.1') {
	let token = '';
	const send = async (method, path, body, headers = {}) => {
		const res = await worker.fetch(new Request(`${SITE}/api/${path}`, {
			method,
			headers: { Origin: SITE, 'CF-Connecting-IP': ip, ...(token && { Authorization: `Bearer ${token}` }), ...headers },
			body: body && JSON.stringify(body),
		}), env);
		// status is the HTTP status. The group's own status is in body.status.
		const data = await res.json();
		return Object.defineProperty({ ...data, status: res.status }, 'body', { value: data });
	};
	const self = {
		get: path => send('GET', path),
		post: (path, body = {}) => send('POST', path, body),
		/* Enter a code, then pick or add a name. Returns the answer to the last step. */
		signIn: async (name = 'Jo', code = APP_CODE) => {
			const r = await send('POST', 'app/code', { code });
			if (!r.token) return r;
			token = r.token;
			const listed = (await send('GET', 'me')).people?.find(x => x.name.toLowerCase() === name.toLowerCase());
			return send('POST', 'app/name', listed ? { id: listed.id } : { name });
		},
		signedIn: () => !!token,
		create: async (body = { name: 'Japan trip', currency: 'AUD', currencies: ['JPY', 'USD'] }, name = 'Jo') => {
			if (!token) await self.signIn(name);
			return send('POST', 'groups/create', body);
		},
		/* Calls inside a group */
		in: (id, name) => send('GET', `g/${id}/${name}`),
		do: (id, name, body = {}) => send('POST', `g/${id}/${name}`, body),
	};
	return self;
}

/* A group with Jo as its organiser */
export async function group() {
	const env = setup(), jo = phone(env);
	const { id } = await jo.create();
	// Nobody joins with a code any more, so code is just the group's id, which the helpers below take
	return { env, jo, id, code: id };
}

/* Someone who is added to the group by name, then signs in as that name. An admin adds them, since an admin acts as an organiser in every group. */
export async function joined(env, id, name) {
	const boss = phone(env, '3.3.3.3');
	await boss.signIn('Annie', ADMIN_CODE);
	await boss.do(id, 'members/add', { name });
	const p = phone(env, '2.2.2.2');
	await p.signIn(name);
	return Object.assign(p, { gid: id });
}
