/* Call the server. Throws an error whose message can be shown to the person. */
export async function api(path, body) {
	let res, data;
	try {
		res = await fetch('/api/' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
		data = await res.json();
	} catch {
		throw new Error("Can't connect. Check your connection and try again.");
	}
	if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
	return data;
}
