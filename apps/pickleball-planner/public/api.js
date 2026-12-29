/* The group this page is showing. The server refuses a change if another one has been opened since. */
export const page = { group: '' };

/* Call the server. Throws an error whose message can be shown to the person. */
export async function api(path, body) {
	let res, data;
	try {
		res = await fetch('/api/' + path, { headers: { ...(page.group && { 'X-Group': page.group }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
		data = await res.json();
	} catch {
		throw new Error("Can't connect. Check your connection and try again.");
	}
	if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
	if (data.in) page.group = data.in.id;
	return data;
}
