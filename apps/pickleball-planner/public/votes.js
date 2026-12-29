import { $, btn, esc, pill } from './ui.js';
import { app, organiser, send } from './state.js';
import { heading, shareButtons } from './share.js';
import { venueLink } from './venues.js';
import { openForm } from './form.js';
import { showDay, showTime } from './dates.js';
import { lockIn, openVote } from './session-form.js';

const current = () => app.S.votes.find(v => v.id === app.open);
const when = t => `${showDay(t.start)}, <span class="nowrap">${showTime(t.start)}</span>`;

const place = t => (t.venue ? esc(t.venue.name) : 'Venue not decided');
const once = list => [...new Set(list)].join(', ');

export const voteCard = v => `<button type="button" class="card session" data-a="open" data-i="${v.id}">
	<b>${once(v.times.map(t => `<span class="nowrap">${showDay(t.start)}</span>`))}</b><span>${once(v.times.map(place))}</span>
	<span class="last"><span class="soft">${v.voted} voted</span>${app.S.me.outside ? '' : v.times.some(t => t.mine) ? pill('Voted', 'yes') : pill('Vote', 'ask')}</span></button>`;

/* The time whose voters are showing */
let shown = '';
function row(t) {
	const open = shown === t.id, label = `${showDay(t.start)}, ${showTime(t.start)}, ${place(t)}`;
	const choice = (answer, text) => `<button type="button" data-a="vote" data-i="${t.id}:${answer}" class="${t.mine === answer ? 'on' : ''}" aria-pressed="${t.mine === answer}">${text}</button>`;
	return `<li class="${open ? 'open' : ''}"><span class="grow"><b>${when(t)}</b><br>${t.venue ? venueLink(t.venue) : place(t)}<br>
		<button type="button" data-a="voters" data-i="${t.id}" class="link" aria-expanded="${open}">${t.yes.length} yes</button></span>
		${app.S.me.outside ? '' : `<div class="answers" role="group" aria-label="${label}">${choice('yes', 'Yes')}${choice('no', 'No')}</div>`}</li>
		${open ? `<li class="who"><span>${esc(t.yes.join(', ')) || 'Nobody yet'}</span></li>` : ''}`;
}

export const votePage = v => `<div>${heading('Which times suit?', organiser() ? btn('voteEdit', 'Edit', 'link') : '')}</div>
	${shareButtons(['vote'])}
	<div class="card"><h2>Times</h2><ul class="times tall">${v.times.map(row).join('')}</ul></div>
	${organiser() ? btn('voteLock', 'Lock in a time', 'go') + btn('cancelForm', 'Cancel vote', 'hot') : ''}`;

export const actions = {
	vote: async i => {
		const [time, answer] = i.split(':'), same = current().times.find(t => t.id === time).mine === answer;
		// Tapping the same answer again clears it
		if (await send('votes/answer', { time, answer: same ? '' : answer })) app.render();
	},
	voters: id => {
		shown = shown === id ? '' : id;
		app.render();
	},
	voteEdit: () => openVote(current()),
	voteLock: () => {
		const { times } = current(), top = Math.max(...times.map(t => t.yes.length)), best = times.find(t => t.yes.length === top);
		openForm('lock', 'Lock in a time', `<div class="ticks">${times.map(t => `<label class="tick"><input type="radio" name="time" value="${t.id}" ${t === best ? 'checked' : ''}>
			<span>${when(t)} (${t.yes.length} yes)<br><span class="soft">${place(t)}</span></span></label>`).join('')}</div>`, 'Next');
	},
};
export const forms = {
	lock: () => {
		const vote = current(), id = $('form').querySelector('[name=time]:checked').value;
		lockIn(vote, vote.times.find(t => t.id === id));
	},
};
