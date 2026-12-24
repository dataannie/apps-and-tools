import { btn, esc, pill, toast } from './ui.js';
import { app, organiser, send } from './state.js';
import { removeButton, secondTap } from './form.js';
import { mapLink, money } from './venues.js';
import { callDay, isPast, showDay, showRange, today } from './dates.js';
import { voteCard, votePage } from './votes.js';
import { openSession } from './session-form.js';

const session = id => app.S.sessions.find(s => s.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const when = s => `${showDay(s.start)}, <span class="nowrap">${showRange(s)}</span>`;
const size = s => `${plural(s.hours, 'hr')}, ${plural(s.courts, 'court')}`;

const isMe = p => p.id === app.S.me.id && !p.guest;
/* This person's own answer: in, pending, out or nothing yet */
const mine = s => ['players', 'pending', 'out'].find(k => s[k].some(isMe)) ?? (s.late.some(isMe) ? 'out' : '');
/* Dropped out late, and still owes a share */
const owes = p => p.released === '';
const LABELS = { players: ["You're in", 'yes'], pending: ['Pending'], out: ["You're out"], '': ['RSVP', 'ask'] };
const label = s => (!isPast(s) || ['players', 'pending'].includes(mine(s)) ? pill(...LABELS[mine(s)]) : '');

const left = s => s.limit - s.players.length;
const spots = s => (left(s) > 0 ? `${plural(left(s), 'spot')} left` : left(s) < 0 ? `${-left(s)} over the limit` : 'Full') + (s.pending.length ? `, ${s.pending.length} pending` : '');

/* Guests are called after their host, with a number if there are several */
function called(p, s) {
	const own = [...s.players, ...s.pending, ...s.late].filter(q => q.guest && q.id === p.id);
	return !p.guest ? p.name : `${p.name}'s guest${own.length > 1 ? ` ${own.findIndex(q => q.rsvp === p.rsvp) + 1}` : ''}`;
}
/* The order people signed up in, with guests after their host */
const ordered = list => {
	const hosts = list.filter(p => !p.guest), guests = list.filter(p => p.guest);
	return [...hosts.flatMap(p => [p, ...guests.filter(g => g.id === p.id)]), ...guests.filter(g => !hosts.some(p => p.id === g.id))];
};

/* A numbered list of players. more adds a button to each one. */
const names = (title, s, list, more) => `<div class="card"><h2>${title} (${list.length})</h2>
	${list.length ? `<ol>${list.map((p, i) => `<li><span class="grow">${esc(called(p, s))}</span>${more(p, i)}</li>`).join('')}</ol>` : '<p class="soft">Nobody yet</p>'}</div>`;

function rsvpCard(s) {
	const at = mine(s), going = at === 'players' || at === 'pending';
	const title = { players: "You're in", pending: "You're pending", out: "You're out", '': 'Are you playing?' }[at];
	return `<div class="card"><h2>${title}</h2><div class="row">
		<button type="button" data-a="rsvp" data-i="in" class="grow ${going ? 'on' : 'go'}" aria-pressed="${going}">${at === 'pending' ? 'Pending' : 'In'}</button>
		<button type="button" data-a="rsvp" data-i="out" class="grow ${at === 'out' ? 'on' : ''}" aria-pressed="${at === 'out'}">Out</button></div>
		${btn('addPlayer', 'Add player')}
		${s.late.some(p => isMe(p) && owes(p)) ? '<p class="hot">You owe a share unless your spot is filled.</p>' : ''}
		<p class="soft">${at === 'out' ? `RSVP by ${showDay(s.by)}` : today() > s.by ? 'RSVP date passed. Dropping out may cost you a share.'
			: `RSVP by ${showDay(s.by)}. After that, dropping out may cost you a share.`}</p></div>`;
}

const card = s => `<button type="button" class="card session" data-a="open" data-i="${s.id}"><b>${when(s)}</b><span>${esc(s.venue.name)}</span>
	<span class="last"><span class="soft">${s.players.length} of ${plural(s.limit, 'player')}${s.pending.length ? `, ${s.pending.length} pending` : ''}</span>${label(s)}</span></button>`;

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

const WHY = { '': 'Owes a share', filled: 'Spot filled', court: 'Court cancelled', waived: 'Waived' };

function page(s) {
	const call = callDay(s.start, s.notice), edit = organiser() && !s.finalised, open = !s.finalised && !isPast(s);
	const remove = p => (edit || (open && p.guest && p.id === app.S.me.id) ? removeButton('removePlayer', p.rsvp, called(p, s)) : '');
	const approve = (p, i) => (edit && left(s) > 0 ? btn('approve', 'Approve', i ? '' : 'go', p.rsvp, `Approve ${called(p, s)}`) : '');
	const total = Math.round(s.courts * s.hours * s.rate * 100) / 100;
	return `<div><h1>${when(s)}</h1><p>${size(s)}<br>${esc(s.venue.name)}<br>${mapLink(s.venue)}</p>
		${edit ? `<p class="soft">${call < today() ? 'Too late to cancel by phone' : `Call venue by ${showDay(call)} to cancel a court`}</p>` : ''}</div>
		${edit ? btn('session', 'Edit', '', s.id) : ''}
		<div class="card"><h2>${s.players.length} of ${plural(s.limit, 'player')}</h2><p class="${left(s) < 0 ? 'hot' : 'soft'}">${spots(s)}</p>
		${organiser() ? `<p class="soft">${plural(s.courts, 'court')} &times; ${plural(s.hours, 'hr')} &times; ${money(s.rate)} = ${money(total)}</p>` : ''}</div>
		${open ? rsvpCard(s) : edit ? btn('addPlayer', 'Add player') : ''}
		${names('Players', s, ordered(s.players), remove)}${s.pending.length ? names('Pending', s, s.pending, (p, i) => approve(p, i) + remove(p)) : ''}
		${s.late.length ? `<div class="card"><h2>Dropped out late</h2><ul>${s.late.map(p => `<li><span>${esc(called(p, s))}<br><span class="${owes(p) ? 'hot' : 'soft'}">${WHY[p.released]}</span></span>
			${edit && (owes(p) || p.released === 'waived') ? btn('waive', owes(p) ? 'Waive charge' : 'Undo', '', p.rsvp, `${owes(p) ? 'Waive' : 'Restore'} the charge for ${called(p, s)}`) : ''}</li>`).join('')}</ul></div>` : ''}
		${s.out.length ? `<div class="card"><h2>Out</h2><p>${s.out.map(p => esc(p.name)).join(', ')}</p></div>` : ''}
		${organiser() ? `<div class="card"><h2>Recent changes</h2><ul>${s.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}`;
}

const go = id => {
	app.open = id;
	app.render();
	scrollTo(0, 0);
};
export const actions = {
	open: go,
	back: () => go(''),
	rsvp: async answer => {
		const before = mine(session(app.open));
		if (!(await send('rsvp', { session: app.open, answer }))) return;
		app.render();
		const now = mine(session(app.open));
		if (now !== before) toast({ players: "You're in", pending: "You're pending", out: "You're out" }[now]);
	},
	approve: async rsvp => {
		if (!(await send('players/approve', { rsvp }))) return;
		app.render();
		const s = session(app.open);
		toast(`${called(s.players.find(p => p.rsvp === rsvp), s)} is in`);
	},
	waive: async rsvp => {
		const waive = owes(session(app.open).late.find(p => p.rsvp === rsvp));
		if (!(await send('players/waive', { rsvp, waive }))) return;
		app.render();
		toast(waive ? 'Charge waived' : 'Charge restored');
	},
	removePlayer: async rsvp => {
		if (!secondTap(rsvp)) return;
		const s = session(app.open), name = called([...s.players, ...s.pending].find(p => p.rsvp === rsvp), s);
		if (await send('players/remove', { rsvp })) toast(`${name} is out`);
		app.render();
	},
	session: id => openSession(session(id)),
};
