import { btn, esc } from './ui.js';
import { app } from './state.js';
import { mine, shown } from './host-store.js';
import { at, hint, isPicked, nextButton, offCourt, showing, tapping, tools, turn } from './host-rounds.js';
import { courtName, player, shortNames } from './rounds.js';
import { clock, timerButtons } from './host-timer.js';
import { icon } from './icons.js';

/* Courts across the whole screen, for a phone, tablet or TV. The controls show for a few seconds after a tap.
   New round takes the place of "Tap for controls", so a double tap there draws a round. */
const HIDE = 7000;
let controls = false, timer, seen = 0, flash = 0;

function hold() {
	clearTimeout(timer);
	timer = setTimeout(() => {
		// Keep them while someone is choosing players or filling in a form
		if (tapping() || document.querySelector('dialog[open]')) return hold();
		controls = false;
		if (app.full) app.render();
	}, HIDE);
}

export function fullScreen() {
	const now = shown(), s = mine() ?? now?.state;
	if (!s) return '';
	const edit = !!mine(), index = edit ? at(s) : s.rounds.length - 1, round = s.rounds[index], total = s.rounds.length;
	if (seen && total > seen) {
		flash = total;
		setTimeout(() => { flash = 0; }, 3000);
	}
	seen = total;
	const names = shortNames(s), number = index, tap = edit ? tapping() : '';
	const exit = btn('hostFull', `${icon('exit')}Exit`, '', '', 'Exit full screen'), [back, on] = edit && round ? turn(s) : ['', ''];
	const heading = `<h1 class="${round ? '' : 'wait'}">${round ? `Round ${number + 1}` : 'Waiting for round 1'}</h1>`;
	const middle = !controls ? '<span class="soft">Tap for controls</span>' : !edit ? '' : round ? nextButton(s) : btn('hostNew', 'Draw round 1', 'go');
	const top = `<div class="top">${heading}<div class="middle">${middle}</div>${clock(s)}</div>${!controls ? ''
		: `<div class="bars">${edit ? `<div class="bar">${back}${on}${timerButtons(s)}</div>` : ''}<div class="bar">${edit && round ? tools(s) : ''}${exit}</div></div>${tap ? `<p class="hot">${hint()}</p>` : ''}`}`;
	const person = id => (tap ? `<button type="button" class="name ${isPicked(id) ? 'on' : ''} ${player(s, id)?.out ? 'away' : ''}" data-a="hostTap" data-i="${esc(id)}" aria-pressed="${isPicked(id)}">${esc(names.get(id) ?? '?')}</button>` : esc(names.get(id) ?? '?'));
	const team = (ids, which, won) => `<div class="team ${which} ${won ? 'won' : ''}"><span>${ids.map(person).join(tap ? ' ' : ' &amp; ')}</span></div>`;
	const courts = [...(round?.matches ?? [])].map(m => {
		const court = s.courts.find(c => c.id === m.court) ?? { number: '?' }, { i, count, a, b, won, score } = showing(m, number), key = `${number}:${m.court}`, called = esc(courtName(court));
		const switcher = controls && edit && !count && m.a.length === 2 ? btn('hostSwitch', `${icon('shuffle')}Shuffle`, '', key, `Switch partners on ${called}`) : count > 1 ? btn('hostGame', `Game ${i + 1} &rsaquo;`, '', key, `Game ${i + 1} of ${count}. Show the next one`) : '<span></span>';
		const points = score ? `${+score[0]}-${+score[1]}` : '', result = controls && edit ? btn('hostScore', points || `${icon('score')}Score`, '', key, `${points ? 'Change the' : 'Add a'} score for ${called}`) : `<span class="points">${points}</span>`;
		return `<article><h2>${switcher}<span>${called}</span>${result}</h2><div class="sides">${team(a, 'a', won === 'a')}${team(b, 'b', won === 'b')}</div></article>`;
	});
	const off = round ? offCourt(s, index, tap) : [];
	return `<div id="full" class="${controls ? 'open' : ''}">${top}<div class="grid" id="grid">${courts.join('')}</div>
		${off.length ? `<div class="off"><span>Resting</span> ${off.map(person).join(tap ? ' ' : ', ')}</div>` : ''}${flash ? `<div class="flash" aria-hidden="true">Round ${flash}</div>` : ''}</div>`;
}

/* How many columns and rows of courts fit on each kind of screen. Any more scroll. */
export function fit() {
	const grid = document.getElementById('grid');
	if (!grid) return;
	const count = Math.max(1, grid.children.length), { clientWidth: w, clientHeight: h } = document.documentElement, wide = w > h;
	const phone = Math.min(w, h) < 512 || w < 640;
	const [most, high] = phone ? (wide ? [2, 2] : [1, 4]) : !wide ? (count <= 4 ? [1, 4] : [2, 3]) : count <= 4 ? [2, 2] : count <= 6 || w < 1280 ? [3, 2] : [4, 2];
	const across = Math.min(most, count), down = Math.min(Math.ceil(count / across), high);
	grid.style.setProperty('--across', across);
	grid.style.setProperty('--down', down);
	// One size for every court, small enough for the widest names. Widths are in letter heights.
	const spans = [...grid.querySelectorAll('.team>span')];
	grid.style.setProperty('--widest', Math.max(5, ...spans.map(t => t.offsetWidth / parseFloat(getComputedStyle(t).fontSize))));
}
addEventListener('resize', () => { if (app.full) fit(); });

export function leaveFull() {
	app.full = false;
	if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
	app.render();
	scrollTo(0, 0);
}
document.addEventListener('fullscreenchange', () => {
	if (!document.fullscreenElement && app.full) leaveFull();
});
/* Any tap shows the controls, and keeps them for longer */
document.addEventListener('click', e => {
	if (!app.full || e.target.closest('dialog')) return;
	hold();
	if (controls || e.target.closest('[data-a="hostGame"]')) return;
	controls = true;
	app.render();
});

export const actions = {
	hostFull: () => {
		if (app.full) return leaveFull();
		app.full = true;
		controls = false;
		seen = 0;
		app.render();
		// An iPhone can't do this, and shows the page across its own screen instead
		document.documentElement.requestFullscreen?.().catch(() => {});
	},
};
