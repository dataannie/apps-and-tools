import { $, toast } from './ui.js';
import { api } from './api.js';
import * as home from './home.js';
import * as expenses from './expenses.js';
import * as owing from './owing.js';
import * as group from './group.js';

const SCREENS = [home, expenses, owing, group];

/* Pages are addresses after the #. Each screen file says which it handles and draws it. */
export async function show() {
	const parts = location.hash.slice(1).split('/');
	const screen = SCREENS.find(s => s.handles?.(parts));
	try {
		$('app').innerHTML = (await screen.draw(parts)) ?? '';
		screen.after?.(parts);
		scrollTo(0, 0);
	} catch (err) {
		if (err.status === 401) return go('');
		toast(err.message);
	}
}

export const go = path => {
	if (location.hash.slice(1) === path) return show();
	location.hash = path;
};

/* Buttons say what they do in data-a, forms in data-form */
document.addEventListener('click', async e => {
	const el = e.target.closest('[data-a]');
	if (!el) return;
	try {
		for (const s of SCREENS) if (s.actions?.[el.dataset.a]) return await s.actions[el.dataset.a](el.dataset.i, el);
	} catch (err) {
		toast(err.message);
	}
});

document.addEventListener('submit', async e => {
	const form = e.target.closest('[data-form]');
	if (!form) return;
	e.preventDefault();
	const button = form.querySelector('[type=submit]');
	button.disabled = true;
	try {
		for (const s of SCREENS) if (s.forms?.[form.dataset.form]) return await s.forms[form.dataset.form](Object.fromEntries(new FormData(form)), form);
	} catch (err) {
		toast(err.message);
	} finally {
		button.disabled = false;
	}
});

/* Boxes that react as you type or tick say so in data-on */
for (const type of ['input', 'change']) {
	document.addEventListener(type, e => {
		const el = e.target.closest('[data-on]');
		if (!el || (type === 'input' && ['checkbox', 'radio'].includes(el.type)) || (type === 'change' && !['checkbox', 'radio'].includes(el.type) && el.tagName !== 'SELECT')) return;
		for (const s of SCREENS) if (s.inputs?.[el.dataset.on]) return s.inputs[el.dataset.on](el);
	});
}

addEventListener('hashchange', show);
api('config').then(c => ($('test').hidden = !c.test), () => {});
show();
