import { $, btn, esc, search, toast } from './ui.js';
import { api } from './api.js';

/* S.role is the code that was used, S.me the name picked and S.names the names it can pick from */
let S = null;
/* The join step to show over the sessions: '', 'code' or 'name' */
let step = '';
let busy = false;

const memberView = () => localStorage.getItem('view') === 'member';
const organiser = () => S.role === 'organiser' && !memberView();
const joining = () => (!S.role ? 'code' : !S.me ? 'name' : step);

/* ---------- screens ---------- */
function joinScreen() {
	const cancel = S.me ? btn('cancel', 'Cancel', 'grow') : '', other = btn('recode', 'Use another code', 'link');
	if (joining() === 'code') {
		return `<form class="card" data-f="code"><label>Code<input id="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40"></label>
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

function render() {
	const at = joining();
	$('test').hidden = !S.test;
	$('title').textContent = !at ? 'Sessions' : S.me ? (at === 'code' ? 'Use another code' : 'Switch player') : 'Join';
	$('who').hidden = !!at;
	$('who').textContent = S.me ? S.me.name + (organiser() ? ' (organiser)' : '') : '';
	$('app').innerHTML = at ? joinScreen() : '<p class="soft">No sessions yet</p>';
}

function drawNames() {
	const input = $('name'), { list, add } = search(S.names, input.value), canAdd = add && S.role === 'member';
	$('names').innerHTML = list.map(n => `<button type="button" data-a="pick" data-i="${esc(n.id)}">${esc(n.name)}</button>`).join('')
		+ (canAdd ? `<button type="button" data-a="add">Add "${esc(add)}"</button>` : '')
		|| `<p class="soft">${add ? 'No match' : 'Type your name'}</p>`;
	input.setAttribute('aria-expanded', 'true');
}

function closeNames() {
	if (!$('names')) return;
	$('names').innerHTML = '';
	$('name').setAttribute('aria-expanded', 'false');
}

/* ---------- actions ---------- */
async function send(path, body) {
	if (busy) return false;
	busy = true;
	try {
		S = await api(path, body);
		return true;
	} catch (err) {
		toast(err.message);
		return false;
	} finally {
		busy = false;
	}
}

async function choose(body) {
	if (!(await send('name', body))) return;
	step = '';
	localStorage.removeItem('view');
	render();
	toast(`Hi ${S.me.name}`);
}

const go = to => {
	step = to;
	$('menu').close();
	render();
};

const ACTIONS = {
	load,
	pick: id => choose({ id }),
	add: () => choose({ name: $('name').value }),
	cancel: () => go(''),
	recode: () => {
		// Before a name is picked, going back to the code box needs no server call
		if (!S.me) S = { test: S.test, role: '', me: null };
		go('code');
	},
	switch: () => go('name'),
	close: () => $('menu').close(),
	view: () => {
		localStorage.setItem('view', memberView() ? 'organiser' : 'member');
		go('');
		toast(organiser() ? 'Organiser view' : 'Member view');
	},
	menu: () => {
		$('menu').innerHTML = `<h2>${esc(S.me.name)}</h2>
			${S.role === 'organiser' ? btn('view', `Switch to ${memberView() ? 'organiser' : 'member'} view`) : ''}
			${btn('switch', 'Switch player')}${btn('recode', 'Use another code')}${btn('close', 'Cancel', 'link')}`;
		$('menu').showModal();
	},
};

const FORMS = {
	code: async () => {
		if (!$('code').value.trim()) return toast('Enter the code');
		if (!(await send('code', { code: $('code').value }))) return;
		step = '';
		render();
	},
	first: () => ($('first').value.trim() ? choose({ name: $('first').value }) : toast('Add your name')),
};

document.addEventListener('click', e => {
	const b = e.target.closest('[data-a]');
	if (b) return ACTIONS[b.dataset.a](b.dataset.i);
	if (e.target === $('menu')) $('menu').close();
	if (e.target.id === 'name') drawNames();
	else if (!e.target.closest('.combo')) closeNames();
});
document.addEventListener('submit', e => {
	e.preventDefault();
	FORMS[e.target.dataset.f]();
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
		const { list: found } = search(S.names, e.target.value), q = e.target.value.trim().toLowerCase();
		const hit = found.find(n => n.name.toLowerCase() === q) ?? (q && found.length === 1 ? found[0] : null);
		if (hit) choose({ id: hit.id });
	} else return;
	e.preventDefault();
});

async function load() {
	try {
		S = await api('me');
		render();
	} catch (err) {
		$('title').textContent = 'Sessions';
		$('app').innerHTML = `<div class="card"><p>${esc(err.message)}</p>${btn('load', 'Try again')}</div>`;
	}
}
load();
