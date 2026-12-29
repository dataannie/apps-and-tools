import { $, btn, esc, search, toast } from './ui.js';
import { combo, lists } from './combo.js';
import { follow } from './links.js';
import { savedAs } from './words.js';
import { app, joining, memberView, organiser, send } from './state.js';

const inGroup = () => (app.S.in?.name && !app.S.admin ? `<p class="soft">${esc(app.S.in.name)}</p>` : '');

export function joinScreen() {
	const { S } = app, cancel = S.me ? btn('cancel', 'Cancel', 'grow') : '', other = btn('recode', 'Use another code', 'link');
	if (joining() === 'code') {
		return `<form class="card" data-f="code"><h2>Enter your code</h2><input class="unseen" type="text" name="username" id="username" autocomplete="username" tabindex="-1" aria-hidden="true">
			<div class="secret"><label for="code">Code</label>
			<div><input type="password" name="code" id="code" autocomplete="current-password" autocapitalize="none" spellcheck="false" maxlength="100" enterkeyhint="go" aria-describedby="code-error">${btn('reveal', '<span>Show</span>', '', '', 'Show code')}</div>
			<p id="code-error" role="alert" hidden></p></div>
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

function reveal(on) {
	const button = document.querySelector('[data-a="reveal"]');
	$('code').type = on ? 'text' : 'password';
	button.firstChild.textContent = on ? 'Hide' : 'Show';
	button.setAttribute('aria-label', on ? 'Hide code' : 'Show code');
}

function codeError(text) {
	$('code-error').textContent = text;
	$('code-error').hidden = !text;
	$('code').setAttribute('aria-invalid', !!text);
	if (text) $('code').focus();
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
	reveal: () => reveal($('code').type === 'password'),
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
		if (!$('code').value.trim()) return codeError('Enter the code');
		// Password managers look for a password field when the form is sent
		reveal(false);
		if (!(await send('code', { code: $('code').value }, codeError))) return;
		$('username').value = savedAs(app.S);
		// The super admin starts on the Groups page
		app.step = app.S.admin ? 'groups' : '';
		app.render();
		// Tells password managers that the code worked. The state is what the Back button goes by, so it stays.
		history.replaceState(history.state, '', location.href);
	},
	first: () => ($('first').value.trim() ? choose({ name: $('first').value }) : toast('Add your name')),
};

// Showing the code leaves the keyboard open
document.addEventListener('mousedown', e => {
	if (e.target.closest('[data-a="reveal"]')) e.preventDefault();
});
document.addEventListener('click', e => {
	if (e.target === $('menu')) $('menu').close();
});
