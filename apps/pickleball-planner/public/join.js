import { $, btn, esc, search, toast } from './ui.js';
import { combo, lists } from './combo.js';
import { follow } from './links.js';
import { app, joining, memberView, organiser, send } from './state.js';

const inGroup = () => (app.S.in?.name && !app.S.admin ? `<p class="soft">${esc(app.S.in.name)}</p>` : '');

export function joinScreen() {
	const { S } = app, cancel = S.me ? btn('cancel', 'Cancel', 'grow') : '', other = btn('recode', 'Use another code', 'link');
	if (joining() === 'code') {
		return `<form class="card" data-f="code"><h2>Enter your code</h2><label>Code<input id="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="100"></label>
			<div class="row">${cancel}<button class="go grow">Continue</button></div></form>`;
	}
	if (S.first) {
		return `<form class="card" data-f="first">${inGroup()}<h2>Add your name</h2><label>Name<input id="first" autocomplete="off" maxlength="24"></label>
			<p class="hint">You'll be the first organiser</p><div class="row"><button class="go grow">Continue</button></div>${other}</form>`;
	}
	return `<div class="card">${inGroup()}<h2>${S.admin ? 'Pick a player name' : 'Pick your name'}</h2>${combo('join', 'Name')}${cancel && `<div class="row">${cancel}</div>`}${other}</div>`;
}

lists.join = typed => {
	const { list, add } = search(app.S.names, typed);
	return [
		...list.map(n => ({ text: n.name, a: 'pick', i: n.id })),
		...(add && app.S.role === 'member' ? [{ text: `Add "${add}"`, a: 'add', fresh: true }] : []),
	];
};

async function choose(body) {
	if (!(await send('name', body))) return;
	app.step = '';
	app.tab = 'sessions';
	app.open = '';
	localStorage.removeItem('view');
	app.render();
	toast(`Hi ${app.S.me.name}`);
	follow();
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
		toast(organiser() ? 'Organiser view' : 'Player view');
	},
	menu: () => {
		$('menu').innerHTML = `<h2>${esc(app.S.me.name)}</h2>
			${app.S.admin ? btn('groups', 'Switch group', 'go') : ''}
			${app.S.role === 'organiser' ? btn('view', `Switch to ${memberView() ? 'organiser' : 'player'} view`) : ''}
			${btn('switch', app.S.me.outside ? 'Pick a player name' : 'Switch player')}${btn('recode', 'Use another code')}${btn('close', 'Cancel')}`;
		$('menu').showModal();
	},
};

export const forms = {
	code: async () => {
		if (!$('code').value.trim()) return toast('Enter the code');
		if (!(await send('code', { code: $('code').value }))) return;
		// The super admin starts on the Groups page
		app.step = app.S.admin ? 'groups' : '';
		app.render();
	},
	first: () => ($('first').value.trim() ? choose({ name: $('first').value }) : toast('Add your name')),
};

document.addEventListener('click', e => {
	if (e.target === $('menu')) $('menu').close();
});
