/* The group this page is showing. The server refuses a change if another one has been opened since. */
export const page = { group: '' };

/* Sessions from before today, as { mark, sessions, hosted }. The server leaves them out of its replies while mark is the latest. */
let kept = null;
function withPast({ past, ...data }, had) {
	const old = past.sessions ? (kept = past) : had;
	// The page keeps a hosted session's card in step by changing it, so it gets its own copies
	return { ...data, sessions: [...old.sessions, ...data.sessions], hosted: [...old.hosted.map(h => ({ ...h })), ...data.hosted] };
}

/* Call the server. Throws an error whose message can be shown to the person. seen is the mark of what the page already
   shows, and the reply is only { same: true } if that's the latest. */
export async function api(path, body, seen) {
	// Another reply can replace kept before this one comes back
	const had = kept;
	let res, data;
	try {
		res = await fetch('/api/' + path, { headers: { 'X-Past': had?.mark ?? '', ...(seen && { 'X-Seen': seen }), ...(page.group && { 'X-Group': page.group }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
		data = await res.json();
	} catch {
		throw new Error("Can't connect. Check your connection and try again.");
	}
	if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
	if (data.in) page.group = data.in.id;
	return data.past ? withPast(data, had) : data;
}
