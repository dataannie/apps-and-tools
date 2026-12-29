/* An error the person should see */
export class Oops extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

export const json = (body, status = 200, headers = {}) =>
	Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...headers } });

export async function readBody(request) {
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== 'object') throw new Oops(400, 'Something went wrong');
	return body;
}

export const hash = async text =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
