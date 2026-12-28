import { btn } from './ui.js';
import { app, organiser } from './state.js';
import { addMonths, isPast, monthDays, oldest, showDay, showMonth, today } from './dates.js';
import { card, owing, wasIn, signedUp } from './sessions.js';
import { openSession } from './session-form.js';
import { voteCard } from './votes.js';
import { hostedNow, hostedPast } from './host.js';

/* The Sessions tab, as a list or a month. day is the date picked in the month. */
let view = 'list', filter = 'attended', month = today().slice(0, 7), day = today();

const FILTERS = {
	all: ['All', () => true],
	// The list starts here, so it always includes a session the person owes for
	attended: ['Attended', s => (!s.cancelled && wasIn(s)) || owing(s)],
	missed: ['Not attended', s => !s.cancelled && !wasIn(s)],
	on: ['Not cancelled', s => !s.cancelled || owing(s)],
	cancelled: ['Cancelled', s => s.cancelled],
};
/* The super admin has nothing attended in a group they don't play in */
const chosen = () => (filter === 'attended' && app.S.me.outside ? 'all' : filter);
const none = text => `<p class="soft">${text}</p>`;

export function browseScreen() {
	const choice = (id, text) => `<button type="button" data-a="show" data-i="${id}" class="${view === id ? 'on' : ''}" aria-pressed="${view === id}">${text}</button>`;
	return `<div class="stack">${organiser() ? `<div class="share">${btn('session', 'New session', 'go')}${btn('hostAdHoc', 'Host ad hoc session')}</div>` : ''}
		<div class="switch" role="group" aria-label="View">${choice('list', 'List')}${choice('month', 'Calendar')}</div>${view === 'list' ? list() : monthView()}</div>`;
}

function list() {
	const { sessions, votes } = app.S, past = sessions.filter(isPast).reverse(), next = sessions.filter(s => !isPast(s));
	const options = Object.entries(FILTERS).map(([id, [name]]) => `<option value="${id}" ${chosen() === id ? 'selected' : ''}>${name}</option>`).join('');
	return `${hostedNow()}<h2>Upcoming</h2>${next.map(card).join('') || none('No sessions yet')}
		${votes.length ? `<h2>Vote on a time</h2>${votes.map(voteCard).join('')}` : ''}
		${past.length ? `<div class="ends"><h2>Past</h2><span class="arrow"><select id="filter" aria-label="Show past sessions">${options}</select></span></div>${past.filter(FILTERS[chosen()][1]).map(card).join('') || none('No sessions')}` : ''}${hostedPast()}`;
}

/* What is on each date, as { card, date, state }. state is mine, open or cancelled. */
function entries() {
	const { sessions, votes } = app.S;
	const shown = sessions.filter(s => !s.cancelled || !isPast(s) || owing(s) || filter === 'cancelled' || filter === 'all');
	return [
		...shown.map(s => ({ card: () => card(s), date: s.start.slice(0, 10), past: isPast(s), state: s.cancelled ? 'cancelled' : signedUp(s) ? 'mine' : 'open' })),
		...votes.flatMap(v => [...new Set(v.times.map(t => t.start.slice(0, 10)))].map(date => ({
			card: () => voteCard(v), date, past: date < today(), state: v.times.some(t => t.start.startsWith(date) && t.mine === 'yes') ? 'mine' : 'open',
		}))),
	];
}

function monthView() {
	const all = entries(), { gap, dates } = monthDays(month), now = today(), on = all.filter(x => x.date === day);
	const cell = d => {
		const here = all.filter(x => x.date === d), mine = here.filter(x => x.state === 'mine'), others = here.filter(x => x.state !== 'mine');
		const says = [mine.length && 'signed up', others.some(x => x.state === 'open') && 'not signed up', others.some(x => x.state === 'cancelled') && 'cancelled'].filter(Boolean);
		const ring = !mine.length ? '' : mine.some(x => !x.past) ? 'ring' : 'ring past';
		return `<button type="button" data-a="day" data-i="${d}" class="${d === day ? 'chosen' : ''} ${d === now ? 'is-today' : ''}" aria-pressed="${d === day}"
			aria-label="${[showDay(d), d === now && 'today', ...says].filter(Boolean).join(', ')}"><span class="number ${ring}">${+d.slice(8)}</span>
			<span class="dots">${others.slice(0, 3).map(x => `<i class="${x.state === 'cancelled' ? 'cancelled' : x.past ? 'past' : ''}"></i>`).join('')}</span></button>`;
	};
	return `<div class="month big"><div class="top">${btn('turn', '&lsaquo;', '', -1, 'Previous month')}<h2>${showMonth(month)}</h2>${btn('turn', '&rsaquo;', '', 1, 'Next month')}</div>
		<div class="days">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<small>${d}</small>`).join('')}${'<b></b>'.repeat(gap)}${dates.map(cell).join('')}</div>
		<div class="ends"><div class="key"><span><i class="circle"></i>Signed up</span><span><i></i>Not signed up</span></div>${month === now.slice(0, 7) ? '' : btn('showToday', 'Today', 'link')}</div></div>
		<h2>${showDay(day)}</h2>${on.map(x => x.card()).join('') || none('No sessions')}
		${organiser() && !on.length && day >= oldest() ? btn('sessionOn', 'New session on this day', '', day) : ''}`;
}

const showToday = () => {
	day = today();
	month = day.slice(0, 7);
};
/* Draw again, and keep the keyboard on the same button */
const redraw = (a, i) => {
	app.render();
	document.querySelector(`[data-a="${a}"][data-i="${i}"]`)?.focus({ preventScroll: true });
};
export const actions = {
	show: id => {
		view = id;
		showToday();
		redraw('show', id);
	},
	turn: by => {
		month = addMonths(month, by);
		redraw('turn', by);
	},
	showToday: () => {
		showToday();
		app.render();
	},
	day: d => {
		day = d;
		redraw('day', d);
	},
	sessionOn: d => openSession(null, d),
};
document.addEventListener('change', e => {
	if (e.target.id !== 'filter') return;
	filter = e.target.value;
	app.render();
	document.getElementById('filter').focus({ preventScroll: true });
});
