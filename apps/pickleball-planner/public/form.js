import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';

/* A labelled box. Its value is sent under the name n. */
export const box = (n, label, value = '', more = 'autocomplete="off"') =>
	`<label>${label}<input name="${n}" value="${esc(value)}" ${more}></label>`;
/* Opens the phone's number pad */
export const number = (n, label, value, mode = 'decimal', more = '') => box(n, label, value, `inputmode="${mode}" autocomplete="off" maxlength="7" ${more}`);

/* Open a form. name says which entry of FORMS saves it, and keep is the button that closes it. */
export function openForm(name, title, boxes, save = 'Save', { keep = 'Cancel', look = 'go' } = {}) {
	$('form').innerHTML = `<form data-f="${name}" novalidate><h2 id="form-title">${title}</h2>${boxes}
		<div class="row foot">${btn('shut', keep, 'grow')}<button class="${look} grow">${save}</button></div></form>`;
	if ($('form').open) return;
	$('form').showModal();
	// Leave the keyboard closed until a box is tapped
	$('form').focus();
}
/* Scroll a long list of scores to the picked one */
export function showPicked() {
	const pad = $('form').querySelector('.pad'), on = pad?.querySelector('.on');
	if (on) pad.scrollTop = on.offsetTop - pad.offsetTop - (pad.clientHeight - on.offsetHeight) / 2;
}
/* Draw an open form again, keeping its place, its list's place and the button that was tapped */
export function redraw(draw) {
	const form = $('form'), { scrollTop } = form, down = form.querySelector('.pad')?.scrollTop, { a, i } = form.contains(document.activeElement) ? document.activeElement.dataset : {};
	draw();
	const pad = form.querySelector('.pad');
	if (pad && down) pad.scrollTop = down;
	form.scrollTop = scrollTop;
	if (a) [...form.querySelectorAll(`[data-a="${a}"]`)].find(b => b.dataset.i === i)?.focus({ preventScroll: true });
}
export const values = () => Object.fromEntries(new FormData($('form').querySelector('form')));

/* done is the message to show, or a function that returns it. then runs before the page is drawn again, and next after it */
export async function saveForm(path, body, done, then, next) {
	if (!(await send(path, body))) return;
	then?.();
	$('form').close();
	app.render();
	next?.();
	toast(typeof done === 'function' ? done() : done);
}

/* Remove buttons need a second tap within a few seconds */
let armed = '', timer;
export const removeButton = (action, id, name) => armed === id
	? btn(action, 'Remove?', 'x armed', id, `Tap again to remove ${name}`) : btn(action, '&#10005;', 'x', id, `Remove ${name}`);
export const removeAll = (action, what) => armed === action
	? btn(action, 'Remove all?', 'clear armed', '', `Tap again to remove all ${what}`) : btn(action, 'Remove all', 'link clear', '', `Remove all ${what}`);
export function secondTap(id) {
	const second = armed === id;
	clearTimeout(timer);
	armed = second ? '' : id;
	if (!second) {
		app.render();
		timer = setTimeout(() => {
			armed = '';
			app.render();
		}, 3500);
	}
	return second;
}

/* Fit forms to the space the keyboard leaves */
const view = window.visualViewport;
function fit() {
	const { style } = document.documentElement;
	style.setProperty('--view-height', view.height + 'px');
	style.setProperty('--view-top', view.offsetTop + 'px');
}
view?.addEventListener('resize', () => {
	fit();
	if (document.activeElement?.matches('dialog :is(input,textarea)')) document.activeElement.scrollIntoView({ block: 'center' });
});
view?.addEventListener('scroll', fit);

/* Tapping a number selects it, so typing replaces it. The tap also moves the cursor, so select once it ends. */
document.addEventListener('focusin', e => {
	if (e.target.inputMode) e.target.dataset.fresh = '1';
});
document.addEventListener('click', e => {
	if (!e.target.dataset?.fresh) return;
	delete e.target.dataset.fresh;
	e.target.select();
});
