import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';
import { box, number, openForm, redraw, saveForm, values } from './form.js';
import { closeCalendar, dateBox, markToday, openCalendar, turnMonth } from './calendar.js';
import { openClock } from './clock.js';
import { callDay, isPast, nextHour, now, oldest, rsvpBy, showDay, today } from './dates.js';
import { owes, priced } from './costs.js';
import { offer } from './share.js';
import { venueBoxes } from './venues.js';

/* The form for a session or a vote. f holds what is in the boxes, byHand the suggestions replaced by hand,
   and adding is what a new venue is being typed in for: f, a time in a vote, or null. old is the session being edited. vote is the
   vote being edited, or being locked in when time is set. voting is true while the form offers several times. */
let f, byHand, old, vote, time, voting, adding;

const MAX_TIMES = 6;
const PER_COURT = 6;
const suggestedLimit = () => (f.courts > 0 ? Math.floor(f.courts) * PER_COURT : '');
const suggestedBy = () => {
	const v = venue(), by = v ? rsvpBy(f.start, v.notice) : '';
	// A played session keeps the date it had
	return by >= today() ? by : played() && old && old.by <= f.start.slice(0, 10) ? old.by : '';
};
const played = () => isPast({ start: f.start, hours: +f.hours || 0 });
/* The venue picked. A session keeps the notice it was created with. The form's own venue may be archived. */
function venue() {
	const own = old ? { ...old.venue, rate: old.perPlayer ? null : old.rate } : time?.venue, saved = app.S.venues.find(v => v.id === f.venue);
	return f.venue === own?.id ? { ...own, ...saved, ...(old && { notice: old.notice }) } : saved;
}

function open(what) {
	({ old, vote, time, voting = false } = what);
	const { day } = what;
	closeCalendar();
	byHand = {};
	const first = (time ?? old)?.venue ?? app.S.venues[0];
	if (old) {
		f = { ...old, venue: old.venue.id, limit: old.limit ?? '', rate: old.rate ?? '' };
		byHand = { limit: f.limit !== suggestedLimit(), rate: f.perPlayer || f.rate !== venue().rate, by: f.by !== rsvpBy(f.start, old.notice) };
	} else {
		f = { start: time?.start ?? (day && day !== today() ? day + 'T09:00' : nextHour()), venue: first?.id ?? '', courts: 2, hours: 2, limit: 12, perPlayer: false };
		suggest('rate', 'by');
		if (voting) f.times = vote.times.map(({ id, start, venue }) => ({ id, start, venue: venue?.id ?? '' }));
	}
	adding = first || voting ? null : f;
	draw();
}
/* Edit a session, or start a new one, which can be on a set day */
export const openSession = (session, day) => open({ old: session, day });
export const openVote = v => open({ vote: v, voting: true });
export const lockIn = (v, t) => open({ vote: v, time: t });

/* The date boxes are start, by, and a number for each time in a vote */
const dateIn = box => (box in f ? f[box] : f.times[box].start);
function setDate(box, value) {
	if (box in f) f[box] = value;
	else f.times[box].start = value;
	if (box !== 'start') return;
	if (played() && f.by > value.slice(0, 10)) byHand.by = false;
	suggest('by');
}

/* Fill in the suggestions, except those replaced by hand */
function suggest(...names) {
	const usual = { limit: suggestedLimit, rate: () => venue()?.rate ?? '', by: suggestedBy };
	for (const n of names) if (!byHand[n]) f[n] = usual[n]();
}

function hints() {
	const use = (name, text) => btn('use', `Use ${text}`, '', name), limit = suggestedLimit(), v = venue(), by = suggestedBy();
	const call = v && callDay(f.start, v.notice);
	return {
		limit: limit && f.limit !== '' && +f.limit !== limit ? `Suggested: ${use('limit', limit)}` : '',
		rate: v && v.rate !== null && !f.perPlayer && f.rate !== '' && +f.rate !== v.rate ? `Usual price: ${use('rate', '$' + v.rate)}` : '',
		by: (call >= today() ? `Call venue by ${showDay(call)}` : '') + (by && f.by !== by ? use('by', showDay(by)) : '') + (f.by ? btn('byClear', 'No RSVP date') : ''),
	};
}

/* The venue list for a session, or for one time in a vote. at is where the venue picked is kept, and own is the saved one, which may be archived. */
function venueList(name, at, own) {
	const list = !own || app.S.venues.some(v => v.id === own.id) ? app.S.venues : [own, ...app.S.venues];
	const option = (id, name) => `<option value="${esc(id)}" ${(adding === at ? '+' : at.venue) === id ? 'selected' : ''}>${esc(name)}</option>`;
	return `<span class="arrow"><select name="${name}" ${voting ? `aria-label="Venue for time ${+name.slice(5) + 1}"` : 'id="venue"'}>${voting ? option('', 'Venue not decided') : ''}${list.map(v => option(v.id, v.name)).join('')}${option('+', '+ Add new venue')}</select></span>
		${adding === at ? `<div class="new-venue"><h2>New venue</h2>${venueBoxes(f)}
			<div class="row">${at.venue || voting ? btn('venueShut', 'Cancel venue', 'grow') : ''}${btn('venueSave', 'Save venue', 'on grow')}</div></div>` : ''}`;
}

const venueBox = () => `<div class="venue"><label for="venue">Venue</label>${venueList('venue', f, (old ?? time)?.venue)}</div>`;

const timeBoxes = () => f.times.map((t, i) => `<div class="offered">${dateBox(String(i), `Time ${i + 1}`, t.start)}${venueList('venue' + i, t, vote?.times.find(o => o.id === t.id)?.venue)}${f.times.length > 2 ? btn('timeRemove', 'Remove', 'link', i, `Remove time ${i + 1}`) : ''}</div>`).join('')
	+ (f.times.length < MAX_TIMES ? btn('timeAdd', 'Add a time') : '');

function details() {
	const hint = hints(), per = (value, text) => `<option value="${value}" ${f.perPlayer === (value === 'player') ? 'selected' : ''}>${text}</option>`;
	return `<div class="pair three">${number('courts', 'Courts', f.courts, 'numeric')}${number('hours', 'Hours', f.hours)}${number('limit', 'Player limit', f.limit, 'numeric', 'placeholder="No limit"')}
		<div class="hint wide" id="hint-limit">${hint.limit}</div></div>
		<div class="price"><label for="rate">Cost (optional)</label>
			<span class="money"><input id="rate" name="rate" value="${esc(f.rate)}" inputmode="decimal" autocomplete="off" maxlength="7"></span>
			<span class="arrow"><select name="per" aria-label="Cost is">${per('hour', 'per court hour')}${per('player', 'per player')}</select></span>
			<div class="hint wide" id="hint-rate">${hint.rate}</div></div>
		${played() && !f.by ? '' : dateBox('by', 'RSVP by (optional)', f.by, { dateOnly: true, hint: hint.by })}`;
}

function draw() {
	const [title, save] = old ? ['Edit session', 'Save'] : time ? ['Lock in session', 'Lock in'] : vote ? ['Edit vote', 'Save'] : ['New session', voting ? 'Start vote' : 'Create session'];
	const choice = old || vote ? '' : `<label class="tick"><input type="checkbox" name="voting" ${voting ? 'checked' : ''}>Let the group vote on times</label>`;
	redraw(() => openForm('session', title, voting ? choice + timeBoxes() : `${dateBox('start', 'Start', f.start, { from: oldest() })}${choice}${venueBox()}${details()}`, save));
}

const pickVenue = (at, id) => {
	at.venue = id;
	adding = null;
	suggest('rate', 'by');
	draw();
};
let picking = '';
export const actions = {
	calendar: name => {
		picking = name;
		openCalendar(name, dateIn(name) || (f.start > today() ? f.start : today()));
		draw();
		$('form').querySelector('.month')?.scrollIntoView({ block: 'nearest' });
	},
	month: by => {
		turnMonth(by);
		draw();
	},
	today: () => {
		markToday();
		draw();
	},
	pickDate: d => {
		closeCalendar();
		if (picking === 'by') {
			f.by = d;
			byHand.by = true;
		} else setDate(picking, d + (dateIn(picking) || f.times[0].start || f.start).slice(10));
		draw();
	},
	clock: box => {
		closeCalendar();
		draw();
		openClock(dateIn(box).slice(11), t => {
			setDate(box, dateIn(box).slice(0, 11) + t);
			draw();
		});
	},
	timeAdd: () => {
		closeCalendar();
		f.times.push({ start: '', venue: f.times.at(-1).venue });
		draw();
	},
	timeRemove: i => {
		closeCalendar();
		if (f.times.splice(i, 1)[0] === adding) adding = null;
		draw();
	},
	byClear: () => {
		closeCalendar();
		f.by = '';
		byHand.by = true;
		draw();
	},
	use: name => {
		byHand[name] = false;
		suggest(name);
		draw();
	},
	venueShut: () => {
		adding = null;
		draw();
	},
	venueSave: async () => {
		const v = values();
		if (!(await send('venues/save', { name: v.newName, address: v.newAddress, rate: v.newRate, notice: v.newNotice }))) return;
		toast(`${v.newName.trim()} saved`);
		for (const name of ['newName', 'newAddress', 'newRate', 'newNotice']) delete f[name];
		pickVenue(adding, app.S.saved);
	},
};
/* When and where. A change to these is worth telling the group. */
const plan = x => x && JSON.stringify([x.start, x.hours, x.venue?.id, x.times?.map(t => [t.start, t.venue?.id])]);
let saveCut;
export const forms = {
	release: () => saveCut({ release: [...$('form').querySelectorAll('[name=release]:checked')].map(b => b.value) }),
	session: () => {
		if (adding) return toast(adding.venue || voting ? 'Save or cancel the new venue first' : 'Save the new venue first');
		const { start, venue, courts, hours, limit, rate, perPlayer, by, times } = f, id = (old ?? vote)?.id, show = () => (app.open = app.S.saved), before = plan(old ?? vote);
		if (voting) return saveForm('votes/save', { id, times }, vote ? 'Saved' : 'Vote started', show, () => {
			const now = app.S.votes.find(v => v.id === id);
			if (now && plan(now) !== before) offer('revote', now);
		});
		const save = more => saveForm('sessions/save', { id, time: time?.id, start, venue, courts, hours, limit, rate, perPlayer, by, ...more }, old ? 'Saved' : time ? 'Session locked in' : 'Session created', show, () => {
			const now = old && app.S.sessions.find(s => s.id === id);
			if (now && !isPast(now) && plan(now) !== before) offer('moved', now);
		});
		const late = old && priced(old) && rate !== '' ? old.late.filter(owes) : [];
		if (!late.length || !(courts < old.courts)) return save();
		// Cutting a court can let late dropouts off
		saveCut = save;
		openForm('release', 'Waive charges for late dropouts?', `<div class="ticks">${late.map(p => `<label class="tick"><input type="checkbox" name="release" value="${p.rsvp}" checked>${esc(p.guest ? `${p.name}'s guest` : p.name)}</label>`).join('')}</div>
			<p class="soft">Ticked players owe nothing.</p>`);
	},
};

$('form').addEventListener('input', e => {
	const { name, value } = e.target;
	if (e.target.form.dataset.f !== 'session') return;
	if (/^venue\d*$/.test(name)) {
		const at = name === 'venue' ? f : f.times[name.slice(5)];
		if (value === '+') {
			adding = at;
			draw();
		} else pickVenue(at, value);
		return $('form').querySelector(`[name=${name}]`).focus();
	}
	if (name === 'voting') {
		voting = e.target.checked;
		closeCalendar();
		if (voting) f.times = [{ start: f.start < now() ? '' : f.start, venue: f.venue }, { start: '', venue: f.venue }];
		else {
			setDate('start', f.times[0].start || f.start);
			f.venue = f.times[0].venue || app.S.venues[0]?.id || '';
			suggest('rate');
		}
		adding = voting || f.venue ? null : f;
		draw();
		return $('form').querySelector('[name=voting]').focus();
	}
	if (name === 'per') {
		// The amount for one doesn't suit the other
		f.perPlayer = byHand.rate = value === 'player';
		f.rate = '';
		suggest('rate');
		draw();
		return $('form').querySelector(f.perPlayer ? '[name=rate]' : '[name=per]').focus();
	}
	f[name] = value;
	if (name === 'limit') byHand.limit = value === '' || +value !== suggestedLimit();
	if (name === 'rate') byHand.rate = f.perPlayer || value === '' || +value !== venue()?.rate;
	if (name === 'courts') {
		suggest('limit');
		e.target.form.elements.limit.value = f.limit;
	}
	if (voting) return;
	// Leave the box being typed in alone
	const hint = hints();
	for (const n of ['limit', 'rate']) $('hint-' + n).innerHTML = hint[n];
});
/* Tapping elsewhere in the form closes the calendar */
$('form').addEventListener('click', e => {
	if (!e.target.closest('.date')) hideCalendar();
});
export function hideCalendar() {
	const open = $('form').querySelector('.month');
	closeCalendar();
	if (!open) return;
	open.closest('.date').querySelector('[data-a=calendar]').setAttribute('aria-expanded', 'false');
	open.remove();
}
