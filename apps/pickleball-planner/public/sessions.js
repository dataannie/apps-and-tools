import { btn, esc, pill } from './ui.js';
import { app, organiser } from './state.js';
import { mapLink, money } from './venues.js';
import { callDay, isPast, showDay, showRange, today } from './dates.js';
import { voteCard, votePage } from './votes.js';
import { openSession } from './session-form.js';

const session = id => app.S.sessions.find(s => s.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const when = s => `${showDay(s.start)}, <span class="nowrap">${showRange(s)}</span>`;
const size = s => `${plural(s.hours, 'hr')}, ${plural(s.courts, 'court')}`;

const names = (title, list) => `<div class="card"><h2>${title} (${list.length})</h2>
	${list.length ? `<ol>${list.map(p => `<li><span>${esc(p.name)}</span></li>`).join('')}</ol>` : '<p class="soft">Nobody yet</p>'}</div>`;
const mine = s => (s.players.some(p => p.id === app.S.me.id) ? pill("You're in", 'yes') : s.pending.some(p => p.id === app.S.me.id) ? pill('Pending') : '');

const card = s => `<button type="button" class="card session" data-a="open" data-i="${s.id}"><b>${when(s)}</b><span>${esc(s.venue.name)}</span>
	<span class="last"><span class="soft">${s.players.length} of ${plural(s.limit, 'player')}${s.pending.length ? `, ${s.pending.length} pending` : ''}</span>${mine(s)}</span></button>`;

export function sessionsScreen() {
	const s = session(app.open);
	if (s) return page(s);
	const vote = app.S.votes.find(v => v.id === app.open);
	if (vote) return votePage(vote);
	const past = app.S.sessions.filter(isPast).reverse(), next = app.S.sessions.filter(x => !isPast(x));
	return `<div class="stack">${organiser() ? btn('session', 'New session', 'go') : ''}
		<h2>Upcoming</h2>${next.map(card).join('') || '<p class="soft">No sessions yet</p>'}
		${app.S.votes.length ? `<h2>Vote on a time</h2>${app.S.votes.map(voteCard).join('')}` : ''}
		${past.length ? `<h2>Past</h2>${past.map(card).join('')}` : ''}</div>`;
}

function page(s) {
	const call = callDay(s.start, s.notice), edit = organiser() && !s.finalised;
	const total = Math.round(s.courts * s.hours * s.rate * 100) / 100;
	return `<div><h1>${when(s)}</h1><p>${size(s)}<br>${esc(s.venue.name)}<br>${mapLink(s.venue)}</p>
		${edit ? `<p class="soft">${call < today() ? 'Too late to cancel by phone' : `Call venue by ${showDay(call)} to cancel a court`}</p>` : ''}</div>
		${edit ? btn('session', 'Edit', '', s.id) : ''}
		<div class="card"><p>${s.players.length} of ${plural(s.limit, 'player')}<br>RSVP by ${showDay(s.by)}</p>
		${organiser() ? `<p class="soft">${plural(s.courts, 'court')} &times; ${plural(s.hours, 'hr')} &times; ${money(s.rate)} = ${money(total)}</p>` : ''}</div>
		${names('Players', s.players)}${s.pending.length ? names('Pending', s.pending) : ''}`;
}

const go = id => {
	app.open = id;
	app.render();
	scrollTo(0, 0);
};
export const actions = {
	open: go,
	back: () => go(''),
	session: id => openSession(session(id)),
};
