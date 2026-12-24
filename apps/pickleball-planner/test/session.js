import { group, join } from './phone.js';
import { addDays, today } from '../public/dates.js';

export const day = n => addDays(today(), n);
export const at = n => ({ start: day(n) + 'T09:00' });
/* A guest from before they were taken out of the app */
export const guest = (env, id, host, status = 'in') =>
	env.DB.prepare('INSERT INTO rsvps (id, session_id, member_id, guest, status) VALUES (?, ?, ?, 1, ?)').bind(crypto.randomUUID(), id, host.id, status).run();
const names = list => list.map(p => (p.guest ? p.name + ' guest' : p.name));

/* Jo's group with a session that has no players yet, and people who have joined the group */
export async function session(limit, people) {
	const { env, jo } = await group();
	const { saved: venue } = await jo.post('venues/save', { name: 'Example Hall', address: '1 Sample St, Brisbane QLD', rate: 25, notice: 36 });
	const plan = { venue, start: day(10) + 'T09:00', hours: 2, courts: 2, limit, rate: 25, by: day(7) };
	const { saved: id } = await jo.post('sessions/save', plan);
	await env.DB.prepare('DELETE FROM rsvps').run();
	const members = [];
	for (const n of people) members.push(await join(env, n));
	const say = (p, answer) => p.post('rsvp', { session: id, answer });
	const now = async () => {
		const [s] = (await jo.me()).sessions;
		return { in: names(s.players), pending: names(s.pending), out: names(s.out), late: s.late.map(p => [p.name, p.released]), s };
	};
	return { env, jo, id, plan, members, say, now, close: () => env.DB.prepare('UPDATE sessions SET rsvp_by = ?').bind(day(-1)).run(), resize: n => jo.post('sessions/save', { ...plan, id, limit: n }) };
}
