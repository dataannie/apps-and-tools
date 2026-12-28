import { $, btn, esc, toast } from './ui.js';
import { app } from './state.js';
import { commit, mine } from './host-store.js';
import { player, rankRest, setPlace } from './rounds.js';

/* Ranking players in the Players tab, by dragging them into order or typing a place */
export const grip = '<i class="grip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h0M15 6h0M9 12h0M15 12h0M9 18h0M15 18h0"/></svg></i>';
export const placeBox = (p, place = '') => `<input class="place-of" value="${place}" placeholder="Rank" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="${esc(p.name)}'s place">`;
export const unranked = `<li class="unranked"><b>Not ranked</b>${btn('hostRankRest', 'Rank all', 'link')}</li>`;

export const actions = { hostRankRest: () => commit(rankRest) };

const rowOf = el => el.closest('[data-rank]');
const find = id => $('app').querySelector(`[data-rank="${CSS.escape(id)}"]`);
const typing = () => (document.activeElement?.matches('.place-of') ? document.activeElement : null);

/* ---------- typing a place ---------- */
/* Saving draws the page again, which would lose a tap on something else. So a typed place waits for the tap to land,
   or is saved just before a button does its work. */
let pressed = false, waiting = null;
function save() {
	if (!waiting) return;
	const { id, typed } = waiting, next = typing() && rowOf(typing()).dataset.rank;
	waiting = null;
	const ok = !typed || /^[1-9]\d*$/.test(typed);
	if (!ok) toast('Use 1 or more');
	if (!mine() || !player(mine(), id)) return;
	if (!ok || !commit(setPlace, id, typed ? +typed : null)) app.render();
	if (next) find(next)?.querySelector('.place-of')?.focus({ preventScroll: true });
}
document.addEventListener('change', e => {
	if (!e.target.matches('.place-of')) return;
	waiting = { id: rowOf(e.target).dataset.rank, typed: e.target.value.trim() };
	const soon = () => setTimeout(save, 0);
	if (pressed) document.addEventListener('pointerup', soon, { once: true });
	else soon();
});
document.addEventListener('click', e => { if (e.target.closest('[data-a]')) save(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter') typing()?.blur(); });

/* ---------- dragging ---------- */
/* { li, y, grab, frame }. y is where the finger is, and grab how far below the top of the row it took hold. */
let drag = null;
const EDGE = 60;

/* Put the row where the finger is, and scroll when that's near the top of the screen or the tabs at the bottom */
function follow() {
	const { li, y, grab } = drag;
	// The page was drawn again
	if (!li.isConnected) return void (drag = null);
	const past = Math.min(0, y - EDGE) + Math.max(0, y - ($('nav').getBoundingClientRect().top || innerHeight) + EDGE);
	if (past) scrollBy(0, Math.max(-12, Math.min(12, past / 4)));
	li.style.transform = '';
	const middle = el => el.offsetTop + el.offsetHeight / 2, list = li.parentElement, half = li.offsetHeight / 2;
	const at = y - grab - list.getBoundingClientRect().top + half;
	// The other rows move, since taking this one off the page would let go of it
	for (let up = li.previousElementSibling; up && at < middle(up); up = li.previousElementSibling) li.after(up);
	for (let down = li.nextElementSibling; down && at > middle(down); down = li.nextElementSibling) li.before(down);
	li.style.transform = `translateY(${Math.max(half, Math.min(list.offsetHeight - half, at)) - middle(li)}px)`;
	drag.frame = requestAnimationFrame(follow);
}
function drop(keep) {
	if (!drag) return;
	const { li, frame } = drag, rows = [...li.parentElement.children], at = rows.indexOf(li), line = rows.findIndex(x => x.matches('.unranked'));
	cancelAnimationFrame(frame);
	drag = null;
	if (!keep || !commit(setPlace, li.dataset.rank, line >= 0 && at > line ? null : at + 1)) app.render();
}
document.addEventListener('pointerdown', e => {
	pressed = true;
	if (!e.target.closest('.grip') || drag || e.button) return;
	e.preventDefault();
	const { rank } = rowOf(e.target).dataset;
	typing()?.blur();
	save();
	const li = find(rank);
	if (!li) return;
	li.querySelector('.grip').setPointerCapture(e.pointerId);
	li.classList.add('held');
	drag = { li, y: e.clientY, grab: e.clientY - li.getBoundingClientRect().top };
	follow();
});
document.addEventListener('pointermove', e => { if (drag) drag.y = e.clientY; });
for (const [end, keep] of [['pointerup', true], ['pointercancel', false]]) document.addEventListener(end, () => {
	pressed = false;
	drop(keep);
});
