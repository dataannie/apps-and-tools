import { $, btn, esc, search, toast } from './ui.js';
import { app, joining, memberView, organiser, send } from './state.js';

export function joinScreen() {
	const { S } = app, cancel = S.me ? btn('cancel', 'Cancel', 'grow') : '', other = btn('recode', 'Use another code', 'link');
	if (joining() === 'code') {
		return `<form class="card" data-f="code"><label>Code<input id="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="100"></label>
			<div class="row">${cancel}<button class="go grow">Continue</button></div></form>`;
	}
	if (S.first) {
		return `<form class="card" data-f="first"><label>Your name<input id="first" autocomplete="off" maxlength="24"></label>
			<p class="hint">You'll be the first organiser</p><div class="row"><button class="go grow">Continue</button></div>${other}</form>`;
	}
	return `<div class="card"><div class="combo"><label for="name">Your name</label>
		<div class="arrow"><input id="name" maxlength="24" role="combobox" aria-expanded="false" aria-controls="names" autocomplete="off" placeholder="Search"></div>
		<div class="options" id="names"></div></div>${cancel && `<div class="row">${cancel}</div>`}${other}</div>`;
}

function drawNames() {
	const input = $('name'), { list, add } = search(app.S.names, input.value), canAdd = add && app.S.role === 'member';
	$('names').innerHTML = list.map(n => btn('pick', esc(n.name), '', n.id)).join('')
		+ (canAdd ? btn('add', `Add "${esc(add)}"`) : '')
		|| `<p class="soft">${add ? 'No match' : 'Type your name'}</p>`;
	input.setAttribute('aria-expanded', 'true');
}

function closeNames() {
	if (!$('names')) return;
	$('names').innerHTML = '';
	$('name').setAttribute('aria-expanded', 'false');
}

async function choose(body) {
	if (!(await send('name', body))) return;
	app.step = '';
	app.tab = 'sessions';
	app.open = '';
	localStorage.removeItem('view');
	app.render();
	toast(`Hi ${app.S.me.name}`);
}

const go = to => {
	app.step = to;
	$('menu').close();
	app.render();
};

export const actions = {
	pick: id => choose({ id }),
	add: () => choose({ name: $('name').value }),
	cancel: () => go(''),
	recode: () => {
		// Before a name is picked, going back to the code box needs no server call
		if (!app.S.me) app.S = { test: app.S.test, role: '', me: null };
		go('code');
	},
	switch: async () => {
		if (await send('me')) go('name');
	},
	close: () => $('menu').close(),
	view: () => {
		localStorage.setItem('view', memberView() ? 'organiser' : 'member');
		app.tab = 'sessions';
		go('');
		toast(organiser() ? 'Organiser view' : 'Member view');
	},
	menu: () => {
		$('menu').innerHTML = `<h2>${esc(app.S.me.name)}</h2>
			${app.S.role === 'organiser' ? btn('view', `Switch to ${memberView() ? 'organiser' : 'member'} view`) : ''}
			${btn('switch', 'Switch player')}${btn('recode', 'Use another code')}${btn('close', 'Cancel', 'link')}`;
		$('menu').showModal();
	},
};

export const forms = {
	code: async () => {
		if (!$('code').value.trim()) return toast('Enter the code');
		if (!(await send('code', { code: $('code').value }))) return;
		app.step = '';
		app.render();
	},
	first: () => ($('first').value.trim() ? choose({ name: $('first').value }) : toast('Add your name')),
};

document.addEventListener('click', e => {
	if (e.target === $('menu')) $('menu').close();
	if (e.target.id === 'name') drawNames();
	else if (!e.target.closest('.combo')) closeNames();
});
document.addEventListener('focusin', e => {
	if (e.target.id === 'name') drawNames();
});
document.addEventListener('input', e => {
	if (e.target.id === 'name') drawNames();
});
document.addEventListener('keydown', e => {
	if (!e.target.closest('.combo')) return;
	const list = [...$('names').querySelectorAll('button')], i = list.indexOf(e.target);
	if (e.key === 'ArrowDown') list[Math.min(i + 1, list.length - 1)]?.focus();
	else if (e.key === 'ArrowUp' && i >= 0) (list[i - 1] ?? $('name')).focus();
	else if (e.key === 'Escape') closeNames();
	else if (e.key === 'Enter' && e.target.id === 'name') {
		// Enter picks an exact match, or the only name left
		const { list: found } = search(app.S.names, e.target.value), q = e.target.value.trim().toLowerCase();
		const hit = found.find(n => n.name.toLowerCase() === q) ?? (q && found.length === 1 ? found[0] : null);
		if (hit) choose({ id: hit.id });
	} else return;
	e.preventDefault();
});
