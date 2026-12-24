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

/* A number from a form box, or null if it is empty, not a number or outside the limits */
export function number(value, max) {
	const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
	return n >= 0 && n <= max ? n : null;
}
