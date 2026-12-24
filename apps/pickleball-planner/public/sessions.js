import { btn, esc, pill, toast } from './ui.js';
import { app, organiser, send } from './state.js';
import { openForm, removeButton, saveForm, secondTap } from './form.js';
import { mapLink, money } from './venues.js';
import { callDay, isPast, showDay, showRange, today } from './dates.js';
import { closed, current, owes, payers, quote, share, total, unpaid } from './costs.js';
import { cents, left, plural, spots } from './words.js';
import { googleLink } from './event.js';
import { linkTo } from './links.js';
import { choices } from './messages.js';
import { shareButtons } from './share.js';
import { votePage } from './votes.js';
import { openSession } from './session-form.js';

const session = id => app.S.sessions.find(s => s.id === id);
const when = s => `${showDay(s.start)}, <span class="nowrap">${showRange(s)}</span>`;
const size = s => `${plural(s.hours, 'hr')}, ${plural(s.courts, 'court')}`;

const isMe = p => p.id === app.S.me.id && !p.guest;
/* This person's own answer: in, pending, out or nothing yet */
const mine = s => ['players', 'pending', 'out'].find(k => s[k].some(isMe)) ?? (s.late.some(isMe) ? 'out' : '');
const LABELS = { players: ["You're in", 'yes'], pending: ['Pending'], out: ["You're out"], '': ['RSVP', 'ask'] };
export const signedUp = s => ['players', 'pending'].includes(mine(s));
export const wasIn = s => mine(s) === 'players';
export const owing = s => s.finalised && unpaid(s).some(p => p.id === app.S.me.id);
/* What this person owes or has paid, once the cost is finalised */
function payLabel(s) {
	const me = s.finalised && payers(s).find(p => p.id === app.S.me.id);
	return !me ? '' : me.paid ? pill(`Paid ${cents(me.amount)}`, 'yes') : pill(`Owing ${cents(me.amount)}`, 'owing');
}
const attended = s => (wasIn(s) ? 'Attended' : 'Not attended');
const label = s => (s.cancelled ? payLabel(s) || pill('Cancelled') : isPast(s) || s.finalised ? payLabel(s) : pill(...LABELS[mine(s)]));
const unpaidNote = s => (organiser() && s.finalised ? `, ${unpaid(s).length ? `${unpaid(s).length} unpaid` : 'all paid'}` : '');
function summary(s) {
	if (s.cancelled) return s.finalised ? `Cancelled${unpaidNote(s)}` : `${plural(s.players.length, 'player')} signed up`;
	if (!isPast(s)) return `${s.players.length} of ${plural(s.limit, 'player')}${s.pending.length ? `, ${s.pending.length} pending` : ''}`;
	return `${attended(s)}, ${plural(s.players.length, 'player')}${unpaidNote(s)}`;
}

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

/* An iPhone gets a file it can add to its own calendar. iPads call themselves Macs, but have a touch screen. */
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
const calendarButton = s => (apple() ? `<a class="btn" href="/api/calendar?session=${s.id}">Add to calendar</a>`
	: `<a class="btn" href="${esc(googleLink(s, linkTo(s.id)))}" target="_blank" rel="noopener">Add to calendar</a>`);

function rsvpCard(s) {
	const at = mine(s), going = at === 'players' || at === 'pending';
	const title = { players: "You're in", pending: "You're pending", out: "You're out", '': 'Are you playing?' }[at];
	return `<div class="card"><h2>${title}</h2><div class="row">
		<button type="button" data-a="rsvp" data-i="in" class="grow ${going ? 'on' : ''}" aria-pressed="${going}">${at === 'pending' ? 'Pending' : 'In'}</button>
		<button type="button" data-a="rsvp" data-i="out" class="grow ${at === 'out' ? 'on' : ''}" aria-pressed="${at === 'out'}">Out</button></div>
		${btn('addPlayer', 'Add other players')}
		${s.late.some(p => isMe(p) && owes(p)) ? '<p class="hot">You owe a share unless your spot is filled.</p>' : ''}
		${s.by ? `<p class="soft">${at === 'out' ? `RSVP by ${showDay(s.by)}` : today() > s.by ? 'RSVP date passed. Dropping out may cost you a share.'
			: `RSVP by ${showDay(s.by)}. After that, dropping out may cost you a share.`}</p>` : ''}</div>`;
}

export const card = s => `<button type="button" class="card session" data-a="open" data-i="${s.id}"><b>${when(s)}</b><span>${esc(s.venue.name)}</span>
	<span class="last"><span class="soft">${summary(s)}</span>${label(s)}</span></button>`;

/* The session or vote being looked at, or nothing if none is open */
export function openPage() {
	const s = session(app.open), vote = app.S.votes.find(v => v.id === app.open);
	return s ? page(s) : vote ? votePage(vote) : '';
}

const WHY = { '': 'Owes a share', filled: 'Spot filled', court: 'Court cancelled', waived: 'Waived' };

function costCard(s) {
	const past = isPast(s) || s.cancelled, fixed = closed(s) || s.finalised, soFar = current(s), full = `${cents(quote(s))} each${fixed ? '' : ' if full'}`;
	return `<div class="card"><div class="ends"><h2>${past ? plural(s.players.length, 'player') : `${s.players.length} of ${plural(s.limit, 'player')}`}</h2><b>${soFar ? `${cents(soFar)} each now` : full}</b></div>
		<div class="ends soft"><span class="${!past && left(s) < 0 ? 'hot' : ''}">${s.cancelled ? '' : past ? attended(s) : spots(s)}</span>${s.finalised ? payLabel(s) : fixed ? '<span>Estimate</span>' : soFar ? `<span>${full}</span>` : ''}</div>
		${organiser() ? `<p class="soft">${plural(s.courts, 'court')} &times; ${plural(s.hours, 'hr')} &times; ${money(s.rate)} = ${cents(total(s))}</p>
			${fixed ? btn('finalise', s.finalised ? 'Reopen cost' : 'Finalise cost', s.finalised ? '' : 'go') : ''}` : ''}</div>`;
}

const paidCard = s => `<div class="card"><h2>Who has paid</h2><ul>${payers(s).map(p => `<li><span class="grow">${esc(p.name)}${p.shares > 1 ? ` <span class="soft">(${p.shares} shares)</span>` : ''}</span><span>${cents(p.amount)}</span>
	${organiser() ? `<label class="tick"><input type="checkbox" data-paid="${p.id}" aria-label="${esc(p.name)} has paid" ${p.paid ? 'checked' : ''}>Paid</label>` : `<span class="${p.paid ? 'soft' : 'hot'}">${p.paid ? 'Paid' : 'Not yet'}</span>`}</li>`).join('')}</ul></div>`;

/* Recent changes stay closed until tapped */
let showChanges = false;

function page(s) {
	const call = callDay(s.start, s.notice), edit = organiser() && !s.finalised && !s.cancelled, open = !s.finalised && !s.cancelled && !isPast(s);
	const remove = p => (edit || (open && p.guest && p.id === app.S.me.id) ? removeButton('removePlayer', p.rsvp, called(p, s)) : '');
	const approve = (p, i) => (edit && left(s) > 0 ? btn('approve', 'Approve', i ? '' : 'go', p.rsvp, `Approve ${called(p, s)}`) : '');
	return `<div><h1>${when(s)}</h1><p>${s.cancelled ? `<span class="hot">Cancelled${s.reason ? `: ${esc(s.reason)}` : ''}</span><br>` : ''}${size(s)}<br>${esc(s.venue.name)}<br>${mapLink(s.venue)}</p>
		${edit && call ? `<p class="soft">${call < today() ? 'Too late to cancel by phone' : `Call venue by ${showDay(call)} to cancel a court`}</p>` : ''}</div>
		${open ? calendarButton(s) : ''}
		${shareButtons(choices(s), edit ? btn('session', 'Edit', 'grow', s.id) : '')}
		${s.cancelled && !s.finalised ? '' : costCard(s)}
		${open ? rsvpCard(s) : edit ? btn('addPlayer', 'Add other players') : ''}
		${names('Players', s, ordered(s.players), remove)}${s.pending.length ? names('Pending', s, s.pending, (p, i) => approve(p, i) + remove(p)) : ''}
		${organiser() && s.late.length ? `<div class="card"><h2>Dropped out late</h2><ul>${s.late.map(p => `<li><span>${esc(called(p, s))}<br><span class="${owes(p) ? 'hot' : 'soft'}">${WHY[p.released]}</span></span>
			${edit && (owes(p) || p.released === 'waived') ? btn('waive', owes(p) ? 'Waive charge' : 'Undo', '', p.rsvp, `${owes(p) ? 'Waive' : 'Restore'} the charge for ${called(p, s)}`) : ''}</li>`).join('')}</ul></div>` : ''}
		${s.finalised ? paidCard(s) : ''}
		${organiser() ? `<details class="card" id="changes" ${showChanges ? 'open' : ''}><summary>Recent changes</summary><ul>${s.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul></details>${s.cancelled ? btn('restore', 'Restore session') : edit ? btn('cancelForm', 'Cancel session', 'hot') : ''}${btn('deleteForm', 'Delete session', 'hot')}` : ''}`;
}

const go = id => {
	showChanges = false;
	app.open = id;
	app.render();
	scrollTo(0, 0);
};
export const actions = {
	open: go,
	back: () => go(''),
	rsvp: async answer => {
		const s = session(app.open), before = mine(s), own = s.players.filter(p => p.id === app.S.me.id).length;
		if (answer === 'out' && own && closed(s)) {
			return openForm('dropOut', 'Drop out?', `<p>The RSVP date has passed. You'll owe a share, about ${cents(share(s) * own)}${own > 1 ? ' with your guests' : ''}, unless your spot is filled.</p>`, 'Drop out', { keep: 'Stay in', look: 'hot' });
		}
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
	restore: async () => {
		if (!(await send('sessions/restore', { session: app.open }))) return;
		app.render();
		toast('Session restored');
	},
	finalise: async () => {
		const finalised = !session(app.open).finalised;
		if (!(await send('sessions/finalise', { session: app.open, finalised }))) return;
		app.render();
		toast(finalised ? 'Cost finalised' : 'Cost reopened');
	},
	waive: async rsvp => {
		const waive = owes(session(app.open).late.find(p => p.rsvp === rsvp));
		if (!(await send('players/waive', { rsvp, waive }))) return;
		app.render();
		toast(`Now ${cents(quote(session(app.open)))} each`);
	},
	removePlayer: async rsvp => {
		if (!secondTap(rsvp)) return;
		const s = session(app.open), name = called([...s.players, ...s.pending].find(p => p.rsvp === rsvp), s);
		if (await send('players/remove', { rsvp })) toast(`${name} is out`);
		app.render();
	},
	session: id => openSession(session(id)),
};
export const forms = {
	dropOut: () => saveForm('rsvp', { session: app.open, answer: 'out' }, "You're out"),
};

document.addEventListener('change', async e => {
	const member = e.target.dataset.paid;
	if (!member) return;
	await send('sessions/paid', { session: app.open, member, paid: e.target.checked });
	app.render();
	document.querySelector(`[data-paid="${member}"]`)?.focus({ preventScroll: true });
});
// This event doesn't bubble, so catch it on the way down
document.addEventListener('toggle', e => {
	if (e.target.id === 'changes') showChanges = e.target.open;
}, true);
