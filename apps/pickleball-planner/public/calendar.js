import { btn } from './ui.js';
import { addMonths, monthDays, showDay, showMonth, showTime, today } from './dates.js';

/* A date button that opens a month calendar, with a time button that opens the clock unless dateOnly is set.
   from is the first date that can be picked.
   at is the calendar that is open: { box, month, mark }. mark highlights today without picking it. */
export const at = { box: '', month: '', mark: false };

export function dateBox(name, label, value, { dateOnly, hint = '', from = today() } = {}) {
	const open = at.box === name;
	return `<div class="date" role="group" aria-label="${label}"><span class="label">${label}</span><div class="row">
		<button type="button" data-a="calendar" data-i="${name}" class="grow" aria-expanded="${open}">${value ? showDay(value) : 'Pick a date'}</button>
		${dateOnly || !value ? '' : btn('clock', showTime(value), 'grow', name, `${label} time, ${showTime(value)}`)}</div>
		${open ? month(value.slice(0, 10), from) : ''}<div class="hint" id="hint-${name}">${hint}</div></div>`;
}

function month(picked, from) {
	const { gap, dates } = monthDays(at.month), t = today();
	const cell = d => {
		const look = d === t && at.mark ? 'mark' : d === picked ? 'on' : d === t ? 'now' : '';
		return `<button type="button" data-a="pickDate" data-i="${d}" class="${look}" ${d < from ? 'disabled' : ''} aria-label="${showDay(d)}"${d === picked ? ' aria-pressed="true"' : ''}>${+d.slice(8)}</button>`;
	};
	return `<div class="month"><div class="top">${btn('month', '&lsaquo;', '', -1, 'Previous month')}<span>${showMonth(at.month)}</span>${btn('month', '&rsaquo;', '', 1, 'Next month')}</div>
		<div class="days">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<small>${d}</small>`).join('')}${'<i></i>'.repeat(gap)}${dates.map(cell).join('')}</div>
		${btn('today', 'Today', 'link')}</div>`;
}

export const openCalendar = (box, value) => Object.assign(at, { box: at.box === box ? '' : box, month: (value || today()).slice(0, 7), mark: false });
export const closeCalendar = () => (at.box = '');
export const turnMonth = by => (at.month = addMonths(at.month, by));
export const markToday = () => Object.assign(at, { month: today().slice(0, 7), mark: true });
