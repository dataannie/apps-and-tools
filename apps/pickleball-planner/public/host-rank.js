import { $, btn, esc, toast } from './ui.js';
import { commit, mine } from './host-store.js';
import { active, player, rankRest, ranking, setPlace, sorted } from './rounds.js';

/* The form for ranking players. Each change is saved as it's made. */
const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h0M15 6h0M9 12h0M15 12h0M9 18h0M15 18h0"/></svg>';
const row = (p, place, away) => `<li class="${away ? 'away' : ''}" data-rank="${esc(p.id)}"><input class="place-of" value="${place}" placeholder="Rank" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="${esc(p.name)}'s place">
	<span>${esc(p.name)}</span><i class="grip">${GRIP}</i></li>`;

function draw() {
	const s = mine(), form = $('form');
	// Another organiser may have just taken over
	if (!s) return form.close();
	const ranked = ranking(s), rest = sorted(s).filter(p => p.rank == null), here = new Set(active(s)), { scrollTop } = form;
	form.innerHTML = `<form data-f="hostRank" novalidate><h2 id="form-title">Rank players</h2>
		<p class="soft">Strongest at the top. Drag to move, or type a place.</p>
		<ul class="order">${ranked.map((p, i) => row(p, i + 1, !here.has(p))).join('')}${rest.length ? `<li class="unranked"><b>Not ranked</b>${btn('hostRankRest', 'Rank all', 'link')}</li>` : ''}${rest.map(p => row(p, '', !here.has(p))).join('')}</ul>
		<div class="row foot">${btn('shut', 'Done', 'go grow')}</div></form>`;
	form.scrollTop = scrollTop;
}

export const actions = {
	hostRank: id => {
		draw();
		$('form').showModal();
		$('form').focus();
		if (id) $('form').querySelector(`[data-rank="${CSS.escape(id)}"]`).scrollIntoView({ block: 'center' });
	},
	hostRankRest: () => {
		commit(rankRest);
		draw();
	},
};
/* Enter on the phone's keyboard saves the place that was typed */
export const forms = { hostRank: () => document.activeElement.blur() };

let pressed = false;
const rowOf = el => el.closest?.('[data-rank]');
document.addEventListener('change', e => {
	if (!e.target.matches('.place-of')) return;
	const typed = e.target.value.trim(), id = rowOf(e.target).dataset.rank;
	if (typed && !/^[1-9]\d*$/.test(typed)) toast('Use 1 or more');
	else if (mine() && player(mine(), id)) commit(setPlace, id, typed ? +typed : null);
	// Let a tap on another box or button land before the list is drawn again
	const soon = () => setTimeout(redraw, 0);
	if (pressed) document.addEventListener('pointerup', soon, { once: true });
	else soon();
});
function redraw() {
	if (drag || !$('form').open || !$('form').querySelector('.order')) return;
	const on = document.activeElement?.matches('.place-of') ? rowOf(document.activeElement).dataset.rank : '';
	draw();
	if (on) $('form').querySelector(`[data-rank="${CSS.escape(on)}"] input`)?.focus({ preventScroll: true });
}

/* ---------- dragging ---------- */
/* { li, y, grab, frame }. y is where the finger is, and grab how far below the top of the row it took hold. */
let drag = null;
const EDGE = 60;

/* Put the row where the finger is, and scroll when that's near the top or bottom of the form */
function follow() {
	const { li, y, grab } = drag, form = $('form'), box = form.getBoundingClientRect(), foot = form.querySelector('.foot').getBoundingClientRect();
	const past = Math.min(0, y - box.top - EDGE) + Math.max(0, y - foot.top + EDGE);
	if (past) form.scrollTop += Math.max(-12, Math.min(12, past / 4));
	li.style.transform = '';
	const middle = el => el.offsetTop + el.offsetHeight / 2, list = li.parentElement, half = li.offsetHeight / 2;
	const at = y - grab - list.getBoundingClientRect().top + half;
	// The other rows move, since taking this one off the page would let go of it
	for (let up = li.previousElementSibling; up && at < middle(up); up = li.previousElementSibling) li.after(up);
	for (let down = li.nextElementSibling; down && at > middle(down); down = li.nextElementSibling) li.before(down);
	// It stays inside the list, or the form would keep growing
	li.style.transform = `translateY(${Math.max(half, Math.min(list.offsetHeight - half, at)) - middle(li)}px)`;
	drag.frame = requestAnimationFrame(follow);
}
function drop(save) {
	if (!drag) return;
	const { li, frame } = drag, rows = [...li.parentElement.children], at = rows.indexOf(li), line = rows.findIndex(x => x.matches('.unranked'));
	cancelAnimationFrame(frame);
	drag = null;
	if (save) commit(setPlace, li.dataset.rank, line >= 0 && at > line ? null : at + 1);
	draw();
}
document.addEventListener('pointerdown', e => {
	pressed = true;
	if (!e.target.closest('.grip') || drag || e.button) return;
	e.preventDefault();
	let li = rowOf(e.target);
	if (document.activeElement?.matches('.place-of')) {
		// Save the place being typed first
		document.activeElement.blur();
		draw();
		li = $('form').querySelector(`[data-rank="${CSS.escape(li.dataset.rank)}"]`);
		if (!li) return;
	}
	li.querySelector('.grip').setPointerCapture(e.pointerId);
	li.classList.add('held');
	drag = { li, y: e.clientY, grab: e.clientY - li.getBoundingClientRect().top };
	follow();
});
document.addEventListener('pointermove', e => { if (drag) drag.y = e.clientY; });
for (const [end, save] of [['pointerup', true], ['pointercancel', false]]) document.addEventListener(end, () => {
	pressed = false;
	drop(save);
});
