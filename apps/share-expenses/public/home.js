import { esc, btn } from './ui.js';
import { api } from './api.js';
import { go } from './app.js';
import { groups, remember } from './store.js';
import { CURRENCIES } from './money.js';

export const handles = ([page]) => ['', 'new', 'join'].includes(page);

/* The join page keeps the group it found, so picking a name needs no second lookup */
let found = null;

const currencies = (pick = 'AUD') => CURRENCIES.map(c => `<option${c === pick ? ' selected' : ''}>${c}</option>`).join('');

function list() {
	const mine = groups();
	return `<section class="screen"><h1>Share expenses</h1>
		${mine.length ? `<div class="list">${mine.map(g => `<a class="row" href="#g/${esc(g.id)}"><b>${esc(g.name)}</b><span>&rsaquo;</span></a>`).join('')}</div>` : '<p class="hint">No groups yet.</p>'}
		<div class="stack"><a class="big" href="#new">Create a group</a><a class="big plain" href="#join">Join with a code</a></div></section>`;
}

const create = () => `<section class="screen"><a class="back" href="#">&lsaquo; Back</a><h1>New group</h1>
	<form data-form="create" class="stack">
		<label>Group name<input name="name" maxlength="24" required autocomplete="off" placeholder="Japan trip"></label>
		<label>Currency<select name="currency">${currencies()}</select></label>
		<label>Your name<input name="me" maxlength="24" required autocomplete="given-name"></label>
		<button type="submit" class="big">Create</button>
	</form></section>`;

const code = (value = '') => `<section class="screen"><a class="back" href="#">&lsaquo; Back</a><h1>Join a group</h1>
	<form data-form="lookup" class="stack">
		<label>Group code<input name="code" value="${esc(value)}" maxlength="12" required autocapitalize="characters" autocomplete="off" class="code"></label>
		<button type="submit" class="big">Next</button>
	</form></section>`;

const names = ({ group, members }) => `<section class="screen"><a class="back" href="#join">&lsaquo; Back</a><h1>${esc(group.name)}</h1>
	<h2>Who are you?</h2>
	<div class="list">${members.map(m => `<button type="button" class="row" data-a="pick" data-i="${esc(m.id)}"><b>${esc(m.name)}</b><span>&rsaquo;</span></button>`).join('')}</div>
	<form data-form="add" class="stack"><label>Not listed? Add your name<input name="name" maxlength="24" autocomplete="given-name"></label>
		<button type="submit" class="big plain">Join</button></form></section>`;

export async function draw([page, arg]) {
	if (page === 'new') return create();
	if (page !== 'join') return list();
	if (!arg) return code();
	if (!found || found.code !== arg) {
		try {
			found = { ...(await api('groups/lookup', { code: arg })), code: arg };
		} catch (err) {
			found = null;
			if (err.status !== 403) throw err;
			go('join');
			throw err;
		}
	}
	return names(found);
}

const enter = r => {
	remember(r.id, r.token, found?.group.name);
	found = null;
	go(`g/${r.id}`);
};

export const actions = {
	pick: async id => enter(await api('groups/join', { code: found.code, id })),
};

export const forms = {
	create: async body => {
		const r = await api('groups/create', body);
		remember(r.id, r.token, body.name);
		go(`g/${r.id}`);
	},
	lookup: ({ code }) => go(`join/${encodeURIComponent(code.trim())}`),
	add: async ({ name }) => enter(await api('groups/join', { code: found.code, name })),
};
