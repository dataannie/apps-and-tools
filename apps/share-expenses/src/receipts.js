import { Oops, json } from './http.js';
import { groupState } from './groups.js';
import { signedIn } from './auth.js';

/* Receipt photos live in R2, one per expense, under <group id>/<expense id>. The phone shrinks them first. */
export const MAX_RECEIPT = 1_500_000;
const key = (groupId, id) => `${groupId}/${id}`;

const kind = b => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 ? 'image/webp' : null);

const bucket = env => {
	if (!env.RECEIPTS) throw new Oops(503, 'Receipts are not set up yet');
	return env.RECEIPTS;
};

/* Only whoever added the expense, or an organiser, can change its receipt. Anyone in the group can look. */
async function expenseFor(db, groupId, id, who, change) {
	const e = typeof id === 'string' && id && (await db.prepare('SELECT created_by FROM expenses WHERE id = ? AND group_id = ?').bind(id, groupId).first());
	if (!e) throw new Oops(404, 'That expense is no longer listed');
	if (change && e.created_by !== who.id && !who.organiser) throw new Oops(403, 'Only whoever added it, or an organiser, can change the receipt');
}

export async function putReceipt({ db, env, request, groupId, who }) {
	const r2 = bucket(env), id = new URL(request.url).searchParams.get('e');
	await expenseFor(db, groupId, id, who, true);
	if (Number(request.headers.get('Content-Length')) > MAX_RECEIPT) throw new Oops(413, 'That photo is too big');
	const bytes = new Uint8Array(await request.arrayBuffer());
	if (bytes.length > MAX_RECEIPT) throw new Oops(413, 'That photo is too big');
	const type = bytes.length > 12 && kind(bytes);
	if (!type) throw new Oops(400, 'Use a JPEG or WebP photo');
	await r2.put(key(groupId, id), bytes, { httpMetadata: { contentType: type } });
	await db.prepare('UPDATE expenses SET receipt = 1 WHERE id = ?').bind(id).run();
}

export async function getReceipt({ db, env, request, groupId, who }) {
	const r2 = bucket(env), id = new URL(request.url).searchParams.get('e');
	await expenseFor(db, groupId, id, who, false);
	const obj = await r2.get(key(groupId, id));
	if (!obj) throw new Oops(404, 'No receipt');
	return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Disposition': 'inline' } });
}

export async function removeReceipt({ db, env, request, groupId, who }) {
	const r2 = bucket(env), id = new URL(request.url).searchParams.get('e');
	await expenseFor(db, groupId, id, who, true);
	await r2.delete(key(groupId, id));
	await db.prepare('UPDATE expenses SET receipt = 0 WHERE id = ?').bind(id).run();
}

/* When an expense is deleted its receipt goes too. The expense is already gone, so a storage hiccup is logged and not shown. */
export async function dropReceipt(env, groupId, id) {
	if (!env.RECEIPTS || typeof id !== 'string') return;
	try {
		await env.RECEIPTS.delete(key(groupId, id));
	} catch (err) {
		console.error(err);
	}
}
