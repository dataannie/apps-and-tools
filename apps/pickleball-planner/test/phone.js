import worker from '../src/worker.js';
import { fakeD1 } from './d1.js';

export const SITE = 'https://example.com';
export const setup = () => ({ DB: fakeD1(), APP_ENV: 'live', MEMBER_CODE: 'rally', ORGANISER_CODE: 'volley' });

/* A phone that keeps its cookie between requests */
export function phone(env, ip = '1.1.1.1') {
	let cookie = '';
	const send = async (method, path, body, headers = {}) => {
		const res = await worker.fetch(new Request(SITE + path, {
			method,
			headers: { Cookie: cookie, Origin: SITE, 'CF-Connecting-IP': ip, ...headers },
			body: body && JSON.stringify(body),
		}), env);
		const set = res.headers.get('Set-Cookie');
		if (set) cookie = set.split(';')[0];
		return { status: res.status, set, ...(await res.json()) };
	};
	return {
		cookie: () => cookie,
		send,
		me: () => send('GET', '/api/me'),
		code: (code, headers) => send('POST', '/api/code', { code }, headers),
		name: body => send('POST', '/api/name', body),
		get: path => send('GET', '/api/' + path),
		post: (path, body = {}) => send('POST', '/api/' + path, body),
	};
}

/* A group with Jo as its organiser */
export async function group() {
	const env = setup(), jo = phone(env);
	await jo.code('volley');
	await jo.name({ name: 'Jo' });
	return { env, jo };
}

/* Someone who joins with the member code */
export async function join(env, name) {
	const p = phone(env);
	await p.code('rally');
	const { me } = await p.name({ name });
	return Object.assign(p, { id: me.id });
}
