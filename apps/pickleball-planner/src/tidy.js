import { addMonths, today } from '../public/dates.js';

/* Delete sessions six months after they are played, and votes six months after their last time.
   Their players, votes, changes and rounds go with them. */
export async function tidy(db) {
	const cutoff = addMonths(today().slice(0, 7), -6) + today().slice(7);
	await db.prepare(`DELETE FROM sessions WHERE CASE status WHEN 'vote'
		THEN (SELECT MAX(starts_at) FROM time_options WHERE session_id = sessions.id) ELSE starts_at END < ?`).bind(cutoff).run();
	await db.prepare('DELETE FROM hosted WHERE session_id IS NULL AND starts_at < ?').bind(cutoff).run();
	await db.prepare('DELETE FROM place_searches WHERE day < ?').bind(today()).run();
}
