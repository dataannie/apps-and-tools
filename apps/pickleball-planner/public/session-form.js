import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';
import { box, number, openForm, redraw, saveForm, values } from './form.js';
import { closeCalendar, dateBox, markToday, openCalendar, turnMonth } from './calendar.js';
import { openClock } from './clock.js';
import { callDay, nextHour, rsvpBy, showDay, today } from './dates.js';
import { venueBoxes } from './venues.js';

/* The session form. f holds what is in the boxes, byHand the suggestions replaced by hand, old the session
   being edited, and adding is true while a new venue is typed into the form. */
let f, byHand, old, adding;

const PER_COURT = 6;
const suggestedLimit = () => (f.courts > 0 ? Math.floor(f.courts) * PER_COURT : '');
const suggestedBy = () => {
	const by = f.venue ? rsvpBy(f.start, venue().notice) : '';
	return by >= today() ? by : '';
};
/* The venue picked. A session keeps the notice it was created with, and its venue may be archived. */
function venue() {
	const saved = app.S.venues.find(v => v.id === f.venue);
	return f.venue === old?.venue.id ? { rate: old.rate, ...saved, notice: old.notice } : saved;
}

export function openSession(session) {
	old = session;
	closeCalendar();
	const [first] = app.S.venues;
	adding = !old && !first;
	if (old) {
		f = { ...old, venue: old.venue.id };
		byHand = { limit: f.limit !== suggestedLimit(), rate: f.rate !== venue().rate, by: f.by !== rsvpBy(f.start, old.notice) };
	} else {
		f = { start: nextHour(), venue: first?.id ?? '', courts: 2, hours: 2, limit: 12, rate: first?.rate ?? '' };
		byHand = {};
		f.by = suggestedBy();
	}
	draw();
}

/* Fill in the suggestions, except those replaced by hand */
function suggest(...names) {
	const now = { limit: suggestedLimit, rate: () => venue()?.rate ?? '', by: suggestedBy };
	for (const n of names) if (!byHand[n]) f[n] = now[n]();
}

function hints() {
	const use = (name, text) => btn('use', `Use ${text}`, '', name), limit = suggestedLimit(), v = venue(), by = suggestedBy();
	const call = v && callDay(f.start, v.notice);
	return {
		limit: limit && +f.limit !== limit ? `Suggested: ${use('limit', limit)}` : '',
		rate: v && (f.rate === '' || +f.rate !== v.rate) ? `Usual price: ${use('rate', '$' + v.rate)}` : '',
		by: (call >= today() ? `Call venue by ${showDay(call)}` : '') + (by && f.by !== by ? use('by', showDay(by)) : ''),
	};
}

function draw() {
	const hint = hints(), hinted = (name, input) => `<div>${input}<div class="hint" id="hint-${name}">${hint[name]}</div></div>`;
	const list = !old || app.S.venues.some(v => v.id === old.venue.id) ? app.S.venues : [old.venue, ...app.S.venues];
	const option = (id, name, on) => `<option value="${esc(id)}" ${on ? 'selected' : ''}>${esc(name)}</option>`;
	redraw(() => openForm('session', old ? 'Edit session' : 'New session', `${dateBox('start', 'Start', f.start)}
		<label>Venue<select name="venue">${list.map(v => option(v.id, v.name, v.id === f.venue && !adding)).join('')}${option('+', '+ Add new venue', adding)}</select></label>
		${adding ? `<div class="new-venue"><h2>New venue</h2>${venueBoxes(f)}
			<div class="row">${f.venue ? btn('venueShut', 'Cancel venue', 'grow') : ''}${btn('venueSave', 'Save venue', 'on grow')}</div></div>` : ''}
		<div class="pair top">${number('courts', 'Courts', f.courts, 'numeric')}${number('hours', 'Hours', f.hours)}
			${hinted('limit', number('limit', 'Player limit', f.limit, 'numeric'))}${hinted('rate', number('rate', '$ per court hour', f.rate))}</div>
		${dateBox('by', 'RSVP by', f.by, { dateOnly: true, hint: hint.by })}`, old ? 'Save' : 'Create session'));
}

const pickVenue = id => {
	f.venue = id;
	adding = false;
	suggest('rate', 'by');
	draw();
};
let picking = '';
export const actions = {
	calendar: name => {
		picking = name;
		openCalendar(name, f[name] || f.start);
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
		} else {
			f.start = d + f.start.slice(10);
			suggest('by');
		}
		draw();
	},
	clock: () => {
		closeCalendar();
		draw();
		openClock(f.start.slice(11), time => {
			f.start = f.start.slice(0, 11) + time;
			suggest('by');
			draw();
		});
	},
	use: name => {
		byHand[name] = false;
		suggest(name);
		draw();
	},
	venueShut: () => {
		adding = false;
		draw();
	},
	venueSave: async () => {
		const v = values();
		if (!(await send('venues/save', { name: v.newName, address: v.newAddress, rate: v.newRate, notice: v.newNotice }))) return;
		toast(`${v.newName.trim()} saved`);
		for (const name of ['newName', 'newAddress', 'newRate', 'newNotice']) delete f[name];
		pickVenue(app.S.saved);
	},
};
export const forms = {
	session: () => {
		if (adding) return toast(f.venue ? 'Save or cancel the new venue first' : 'Save the new venue first');
		const { start, venue, courts, hours, limit, rate, by } = f;
		return saveForm('sessions/save', { id: old?.id, start, venue, courts, hours, limit, rate, by }, old ? 'Saved' : 'Session created', () => (app.open = app.S.saved));
	},
};

$('form').addEventListener('input', e => {
	const { name, value } = e.target;
	if (e.target.form.dataset.f !== 'session') return;
	if (name === 'venue') {
		if (value !== '+') return pickVenue(value);
		adding = true;
		return draw();
	}
	f[name] = value;
	if (name === 'limit') byHand.limit = value !== '' && +value !== suggestedLimit();
	if (name === 'rate') byHand.rate = value !== '' && +value !== venue()?.rate;
	if (name === 'courts') {
		suggest('limit');
		e.target.form.elements.limit.value = f.limit;
	}
	// Leave the box being typed in alone
	const hint = hints();
	for (const n of ['limit', 'rate']) $('hint-' + n).innerHTML = hint[n];
});
/* Tapping elsewhere in the form closes the calendar */
$('form').addEventListener('click', e => {
	const open = $('form').querySelector('.month');
	if (!open || e.target.closest('.date')) return;
	closeCalendar();
	open.closest('.date').querySelector('[data-a=calendar]').setAttribute('aria-expanded', 'false');
	open.remove();
});
