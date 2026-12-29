import { btn, esc, pill, toast } from './ui.js';
import { app, organiser, send } from './state.js';
import { openForm, removeButton, saveForm, secondTap } from './form.js';
import { locationCard, money } from './venues.js';
import { callDay, isPast, showDay, showRange, today } from './dates.js';
import { closed, current, owes, payers, priced, quote, share, total, unpaid } from './costs.js';
import { cents, left, plural, spots, turnout } from './words.js';
import { choices } from './messages.js';
import { called, ordered, playerLines } from './players.js';
import { copy, heading, shareButtons } from './share.js';
import { votePage } from './votes.js';
import { openSession } from './session-form.js';
import { hostButton } from './host.js';

const session = id => app.S.sessions.find(s => s.id === id);
const when = s => `${showDay(s.start)}, <span class="nowrap">${showRange(s)}</span>`;
const size = s => `${plural(s.hours, 'hour')}, ${plural(s.courts, 'court')}${s.cancelled ? '' : ' booked'}`;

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
const label = s => (s.cancelled ? payLabel(s) || pill('Cancelled') : isPast(s) || s.finalised ? payLabel(s) : app.S.me.outside ? '' : pill(...LABELS[mine(s)]));
const unpaidNote = s => (organiser() && s.finalised ? `, ${unpaid(s).length ? `${unpaid(s).length} unpaid` : 'all paid'}` : '');
function summary(s) {
	if (s.cancelled) return s.finalised ? `Cancelled${unpaidNote(s)}` : `${plural(s.players.length, 'player')} signed up`;
	if (!isPast(s)) return `${turnout(s)}${s.pending.length ? `, ${s.pending.length} pending` : ''}`;
	return `${app.S.me.outside ? '' : `${attended(s)}, `}${plural(s.players.length, 'player')}${unpaidNote(s)}`;
}

/* A numbered list of players. more adds a button to each one. */
const names = (title, s, list, more, foot = '') => `<div class="card"><h2>${title} (${list.length})</h2>
	${list.length ? `<ol>${list.map(p => `<li><span class="grow">${esc(called(p, s))}</span>${more(p)}</li>`).join('')}</ol>` : '<p class="soft">Nobody yet</p>'}${foot}</div>`;

const calendarButton = s => `<a class="btn" href="/api/calendar?session=${s.id}">Add to calendar</a>`;

/* What a late dropout owes */
const charge = s => (s.perPlayer ? cents(share(s)) : 'a share');

function rsvpCard(s) {
	const warn = text => (priced(s) ? `. You may owe ${charge(s)} if you ${text}.` : '');
	const at = mine(s), going = at === 'players' || at === 'pending';
	const title = { players: "You're in", pending: "You're pending", out: "You're out", '': 'Are you playing?' }[at];
	return `<div class="card ${at ? '' : 'ask'}"><h2>${title}</h2><div class="row">
		<button type="button" data-a="rsvp" data-i="${going ? '' : 'in'}" class="grow ${going ? 'on' : ''}" aria-pressed="${going}">${at === 'pending' ? 'Pending' : 'In'}</button>
		<button type="button" data-a="rsvp" data-i="${at === 'out' ? '' : 'out'}" class="grow ${at === 'out' ? 'on' : ''}" aria-pressed="${at === 'out'}">Out</button></div>
		${btn('addPlayer', 'Add other players')}
		${priced(s) && s.late.some(p => isMe(p) && owes(p)) ? `<p class="hot">You owe ${charge(s)} unless your spot fills.</p>` : ''}
		${s.by ? `<p class="soft">${at === 'out' ? `RSVP by ${showDay(s.by)}` : today() > s.by ? `RSVPs closed${warn('drop out')}`
			: `RSVP by ${showDay(s.by)}${warn('drop out later')}`}</p>` : ''}</div>`;
}

export const card = s => `<button type="button" class="card session" data-a="open" data-i="${s.id}"><b>${when(s)}</b><span>${esc(s.venue.name)}</span>
	<span class="last"><span class="soft">${summary(s)}</span>${label(s)}</span></button>`;

/* The session or vote being looked at, or nothing if none is open */
export function openPage() {
	const s = session(app.open), vote = app.S.votes.find(v => v.id === app.open);
	return s ? page(s) : vote ? votePage(vote) : '';
}

const WHY = { filled: 'Spot filled', court: 'Court cancelled', waived: 'Waived' };

function costCard(s) {
	const past = isPast(s) || s.cancelled, fixed = closed(s) || s.finalised, soFar = current(s), split = priced(s) && !s.perPlayer;
	const full = !priced(s) || (split && !fixed && !quote(s) && s.rate) ? '' : `${cents(quote(s))} each${fixed || s.perPlayer ? '' : s.limit === null ? ' now' : ' if full'}`;
	const place = s.cancelled ? '' : past ? (app.S.me.outside ? '' : attended(s)) : spots(s), note = s.finalised ? payLabel(s) : split && fixed ? '<span>Estimate</span>' : soFar ? `<span>${full}</span>` : '';
	const sum = !priced(s) ? '' : s.perPlayer ? `${payers(s).reduce((n, p) => n + p.shares, 0)} &times; ${money(s.rate)}` : `${plural(s.courts, 'court')} &times; ${plural(s.hours, 'hr')} &times; ${money(s.rate)}`;
	return `<div class="card"><div class="ends"><h2>${past ? plural(s.players.length, 'player') : turnout(s)}</h2><b>${soFar ? `${cents(soFar)} each now` : full}</b></div>
		${place || note ? `<div class="ends soft"><span class="${!past && left(s) < 0 ? 'hot' : ''}">${place}</span>${note}</div>` : ''}
		${organiser() && sum ? `<p class="soft">${sum} = ${cents(total(s))}</p>
			${fixed ? btn('finalise', s.finalised ? 'Reopen cost' : 'Finalise cost', s.finalised ? '' : 'go') : ''}` : ''}</div>`;
}

const paidCard = s => `<div class="card"><h2>Who has paid</h2><ul>${payers(s).map(p => `<li><span class="grow">${esc(p.name)}${p.shares > 1 ? ` <span class="soft">(${p.shares} shares)</span>` : ''}</span><span>${cents(p.amount)}</span>
	${organiser() ? `<label class="tick"><input type="checkbox" data-paid="${p.id}" aria-label="${esc(p.name)} has paid" ${p.paid ? 'checked' : ''}>Paid</label>` : `<span class="${p.paid ? 'soft' : 'hot'}">${p.paid ? 'Paid' : 'Not yet'}</span>`}</li>`).join('')}</ul></div>`;

/* Recent changes stay closed until tapped */
let showChanges = false;

function page(s) {
	const call = callDay(s.start, s.notice), edit = organiser() && !s.finalised && !s.cancelled, open = !s.finalised && !s.cancelled && !isPast(s);
	const remove = p => (edit || (open && p.guest && p.id === app.S.me.id) ? removeButton('removePlayer', p.rsvp, called(p, s)) : '');
	const approve = p => (edit && left(s) > 0 ? btn('approve', 'Approve', '', p.rsvp, `Approve ${called(p, s)}`) : '');
	const notice = !edit || !call || isPast(s) ? '' : call < today() ? 'Too late to cancel by phone' : `Call venue by ${showDay(call)} to cancel a court`;
	return `<div>${heading(when(s), edit ? btn('session', 'Edit', 'link', s.id) : '')}${s.cancelled ? `<p class="hot">Cancelled${s.reason ? `: ${esc(s.reason)}` : ''}</p>` : ''}
		${locationCard(s.venue, size(s), notice)}</div>
		${shareButtons(choices(s), open ? calendarButton(s) : '')}
		${hostButton(s)}
		${open ? (app.S.me.outside ? btn('addPlayer', 'Add players') : rsvpCard(s)) : ''}
		${s.cancelled && !s.finalised ? '' : costCard(s)}
		${edit && !open ? btn('addPlayer', 'Add other players') : ''}
		${names('Players', s, ordered(s.players), remove, organiser() && open && s.players.length ? btn('copyPlayers', 'Copy player list') : '')}${s.pending.length ? names('Pending', s, s.pending, p => approve(p) + remove(p)) : ''}
		${organiser() && s.late.length ? `<div class="card"><h2>Dropped out late</h2><ul>${s.late.map(p => `<li><span>${esc(called(p, s))}${priced(s) ? `<br><span class="${owes(p) ? 'hot' : 'soft'}">${owes(p) ? `Owes ${charge(s)}` : WHY[p.released]}</span>` : ''}</span>
			${edit && priced(s) && (owes(p) || p.released === 'waived') ? btn('waive', owes(p) ? 'Waive charge' : 'Undo', '', p.rsvp, `${owes(p) ? 'Waive' : 'Restore'} the charge for ${called(p, s)}`) : ''}</li>`).join('')}</ul></div>` : ''}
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
	back: () => {
		if (!app.hosting && app.tab === 'sessions') return go('');
		app.hosting = '';
		app.tab = 'sessions';
		app.render();
		scrollTo(0, 0);
	},
	// Tapping the chosen answer again sends '', which clears it
	rsvp: async answer => {
		const s = session(app.open), before = mine(s), own = s.players.filter(p => p.id === app.S.me.id).length;
		if (answer !== 'in' && own && closed(s) && priced(s)) {
			return openForm('dropOut', 'Drop out?', `<p>RSVPs have closed. You'll owe ${s.perPlayer ? '' : 'about '}${cents(share(s) * own)}${own > 1 ? ' with your guests' : ''} unless your spot fills.</p>`, 'Drop out', { keep: 'Stay in', look: 'hot' });
		}
		if (!(await send('rsvp', { session: app.open, answer }))) return;
		app.render();
		const now = mine(session(app.open));
		if (now !== before) toast({ players: "You're in", pending: "You're pending", out: "You're out", '': 'RSVP cleared' }[now]);
		// A late dropout stays out
		else if (!answer) toast('RSVPs have closed');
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
		const s = session(app.open);
		toast(s.perPlayer ? `Charge ${waive ? 'waived' : 'restored'}` : `Now ${cents(quote(s))} each`);
	},
	removePlayer: async rsvp => {
		if (!secondTap(rsvp)) return;
		const s = session(app.open), name = called([...s.players, ...s.pending].find(p => p.rsvp === rsvp), s);
		if (await send('players/remove', { rsvp })) toast(`${name} is out`);
		app.render();
	},
	copyPlayers: () => copy(playerLines(session(app.open)), 'Player list copied'),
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
