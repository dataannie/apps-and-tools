import { known } from './venues.js';
import { Oops } from './http.js';
import { isTime, now } from '../public/dates.js';

const VOTING = "SELECT id FROM sessions WHERE id = ? AND status = 'vote'";
const MAX_TIMES = 6;

/* Every open vote, earliest first. yes is in the order people voted, and mine is this person's answer. */
export async function votes(db, { me, group }) {
	const [{ results: open }, { results: times }, { results: answers }] = await Promise.all([
		db.prepare(
			"SELECT id FROM sessions WHERE group_id = ? AND status = 'vote'",
		).bind(group).all(),
		db.prepare(
			`SELECT o.id, o.session_id, o.starts_at, v.id AS venue_id, v.name, v.address, v.rate_cents, v.notice_hours
			FROM sessions s JOIN time_options o ON o.session_id = s.id LEFT JOIN venues v ON v.id = o.venue_id
			WHERE s.group_id = ? AND s.status = 'vote' ORDER BY o.starts_at, v.name COLLATE NOCASE`,
		).bind(group).all(),
		db.prepare(
			`SELECT a.option_id, a.answer, m.id, m.name FROM sessions s JOIN time_options o ON o.session_id = s.id JOIN votes a ON a.option_id = o.id
			JOIN members m ON m.id = a.member_id AND m.removed = 0 WHERE s.group_id = ? AND s.status = 'vote' ORDER BY a.seq`,
		).bind(group).all(),
	]);
	const time = o => {
		const given = answers.filter(a => a.option_id === o.id);
		return {
			id: o.id, start: o.starts_at,
			venue: o.venue_id && { id: o.venue_id, name: o.name, address: o.address, rate: o.rate_cents / 100, notice: known(o.notice_hours) },
			yes: given.filter(a => a.answer === 'yes').map(a => a.name), mine: given.find(a => a.id === me.id)?.answer ?? '',
		};
	};
	return open.map(s => {
		const own = times.filter(o => o.session_id === s.id), ids = new Set(own.map(o => o.id));
		return {
			id: s.id,
			times: own.map(time),
			voted: new Set(answers.filter(a => ids.has(a.option_id)).map(a => a.id)).size,
		};
	}).sort((a, b) => (a.times[0].start < b.times[0].start ? -1 : 1));
}

/* Start a vote, or change the one with this id. Returns its id. times is a list of { id, start, venue }.
   A time that keeps its id and start keeps its votes, even at another venue. Any other time starts with none. */
export async function saveVote(db, who, body) {
	const old = body.id ? await db.prepare("SELECT id FROM sessions WHERE id = ? AND group_id = ? AND status = 'vote'").bind(String(body.id), who.group).first() : null;
	if (body.id && !old) throw new Oops(404, 'That vote is no longer open');
	const { results: before } = await db.prepare('SELECT id, starts_at, venue_id FROM time_options WHERE session_id = ?').bind(old?.id ?? '').all();
	const same = t => before.find(o => o.id === t.id && o.starts_at === t.start);
	// A page opened before each time had a venue sends one for the whole vote
	const venueOf = t => (t.venue === undefined ? same(t)?.venue_id ?? body.venue : t.venue) || null;
	const times = (Array.isArray(body.times) ? body.times : []).filter(t => t?.start).map(t => ({ id: t.id, start: t.start, venue: venueOf(t) }));
	if (times.length < 2) throw new Oops(400, 'Add at least two times');
	if (times.length > MAX_TIMES) throw new Oops(400, `Add up to ${MAX_TIMES} times`);
	if (new Set(times.map(t => JSON.stringify([t.start, t.venue]))).size < times.length) throw new Oops(400, 'Two times are the same');
	if (times.some(t => !isTime(t.start) || (!same(t) && t.start < now()))) throw new Oops(400, 'Pick a future time');
	const { results: saved } = await db.prepare('SELECT id, archived FROM venues WHERE group_id = ?').bind(who.group).all();
	// A time can keep a venue that has been removed from the list
	const allowed = t => saved.some(v => v.id === t.venue && (!v.archived || before.some(o => o.id === t.id && o.venue_id === v.id)));
	if (times.some(t => t.venue && !allowed(t))) throw new Oops(400, 'Choose a venue');

	const id = old?.id ?? crypto.randomUUID(), kept = times.filter(same).map(t => t.id);
	const [{ meta }] = await db.batch([
		old ? db.prepare("UPDATE sessions SET venue_id = NULL WHERE id = ? AND status = 'vote'").bind(id)
			: db.prepare("INSERT INTO sessions (id, status, group_id) VALUES (?, 'vote', ?)").bind(id, who.group),
		db.prepare(`DELETE FROM time_options WHERE session_id IN (${VOTING}) AND id NOT IN (${kept.map(() => '?').join()})`).bind(id, ...kept),
		// The check that voting is still open is part of each write, in case another organiser locks in a time
		...times.filter(t => !same(t)).map(t =>
			db.prepare(`INSERT INTO time_options (id, session_id, starts_at, venue_id) SELECT ?, id, ?, ? FROM (${VOTING})`).bind(crypto.randomUUID(), t.start, t.venue, id)),
		...times.filter(t => same(t) && same(t).venue_id !== t.venue).map(t =>
			db.prepare(`UPDATE time_options SET venue_id = ? WHERE id = ? AND session_id IN (${VOTING})`).bind(t.venue, t.id, id)),
		db.prepare(`INSERT INTO changes (session_id, description) SELECT id, ? FROM (${VOTING})`).bind(`${who.me.name} ${old ? 'edited' : 'started'} the vote`, id),
	]);
	if (!meta.changes) throw new Oops(409, 'That vote is no longer open');
	return id;
}

/* Answer yes or no for one time, or clear the answer */
export async function answer(db, who, body) {
	if (!who?.me) throw new Oops(401, 'Enter the code again');
	if (who.me.outside) throw new Oops(409, 'Pick a player name first');
	const option = String(body.time);
	const open = await db.prepare("SELECT o.id FROM time_options o JOIN sessions s ON s.id = o.session_id WHERE o.id = ? AND s.group_id = ? AND s.status = 'vote'").bind(option, who.group).first();
	if (!open) throw new Oops(404, 'That time is no longer open for votes');
	if (body.answer === '') {
		await db.prepare('DELETE FROM votes WHERE option_id = ? AND member_id = ?').bind(option, who.me.id).run();
		return;
	}
	if (body.answer !== 'yes' && body.answer !== 'no') throw new Oops(400, 'Answer Yes or No');
	// A changed answer joins the end of the order. Sending the same one again keeps its place.
	await db.prepare(
		`INSERT OR REPLACE INTO votes (option_id, member_id, answer) SELECT o.id, ?1, ?2 FROM time_options o
		WHERE o.id = ?3 AND NOT EXISTS (SELECT 1 FROM votes WHERE option_id = ?3 AND member_id = ?1 AND answer = ?2)`,
	).bind(who.me.id, body.answer, option).run();
}

/* A cancelled vote is removed, with its times and answers */
export async function cancelVote(db, who, { vote }) {
	const { meta } = await db.prepare("DELETE FROM sessions WHERE id = ? AND group_id = ? AND status = 'vote'").bind(String(vote), who.group).run();
	if (!meta.changes) throw new Oops(404, 'That vote is no longer open');
}
