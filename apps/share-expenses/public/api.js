import { tokenFor } from './store.js';

/* Call the server. Throws an error whose message can be shown to the person. */
export async function api(path, body) {
	const group = path.match(/^g\/([\w-]+)\//)?.[1], token = group && tokenFor(group);
	let res, data;
	try {
		res = await fetch('/api/' + path, {
			method: body ? 'POST' : 'GET',
			headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
			body: body && JSON.stringify(body),
		});
		data = await res.json();
	} catch {
		throw new Error("Can't connect. Check your connection and try again.");
	}
	if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
	return data;
}

/* A photo going up or coming back. Gives the Response. */
export async function apiFile(path, method = 'GET', body) {
	const group = path.match(/^g\/([\w-]+)\//)?.[1], token = group && tokenFor(group);
	let res;
	try {
		res = await fetch('/api/' + path, { method, headers: { ...(body && { 'Content-Type': body.type }), ...(token && { Authorization: `Bearer ${token}` }) }, body });
	} catch {
		throw new Error("Can't connect. Check your connection and try again.");
	}
	if (!res.ok) throw Object.assign(new Error((await res.json().catch(() => ({}))).error || 'Something went wrong'), { status: res.status });
	return res;
}
