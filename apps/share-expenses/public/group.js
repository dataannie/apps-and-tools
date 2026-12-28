import { esc, btn, toast, sheet } from './ui.js';
import { api } from './api.js';
import { go, show } from './app.js';
import { remember, forget } from './store.js';
import { tab } from './expenses.js';
import { tab as owing } from './owing.js';

export const handles = ([page]) => page === 'g';

/* The tabs of a group. Each is { label, draw(state, id) }. */
const TABS = { expenses: { label: 'Expenses', draw: tab }, balances: { label: 'Balances', draw: owing }, members: { label: 'Members', draw: members } };

let state = null;

const bar = (id, tab) => `<nav class="tabs">${Object.entries(TABS).map(([k, t]) => `<a href="#g/${id}/${k}"${k === tab ? ' aria-current="page"' : ''}>${t.label}</a>`).join('')}</nav>`;

function members(s) {
	const organiser = s.me.organiser;
	return `<div class="list">${s.members.map(m => `<div class="row"><b>${esc(m.name)}${m.id === s.me.id ? ' (you)' : ''}</b>
		<span class="tag">${m.organiser ? 'Organiser' : ''}</span>
		${organiser ? btn('manage', '&hellip;', 'icon', m.id, `Manage ${m.name}`) : m.id === s.me.id ? btn('manage', 'Rename', 'small', m.id) : ''}</div>`).join('')}</div>
		${organiser ? `<form data-form="add-member" class="inline"><input name="name" maxlength="24" placeholder="Add a member" required autocomplete="off" aria-label="New member's name"><button type="submit">Add</button></form>` : ''}
		<div class="card"><p class="hint">Group code</p><p class="code-big">${esc(s.group.code)}</p>${btn('invite', 'Copy invite', 'big plain')}</div>
		${btn('leave', 'Leave on this phone', 'link')}`;
}

export async function draw([, id, tab = 'expenses']) {
	state = await api(`g/${id}/state`);
	remember(id, undefined, state.group.name);
	return `<section class="screen"><a class="back" href="#">&lsaquo; Groups</a><h1>${esc(state.group.name)}</h1>${bar(id, tab)}${TABS[tab].draw(state, id)}</section>`;
}

const id = () => location.hash.split('/')[1];
const call = async (name, body) => {
	state = await api(`g/${id()}/${name}`, body);
	sheet();
	await show();
};

export const actions = {
	invite: async () => {
		const link = `${location.origin}/#join/${state.group.code}`;
		const text = `Join "${state.group.name}" on Share expenses: ${link}`;
		if (navigator.share) return navigator.share({ text }).catch(() => {});
		await navigator.clipboard.writeText(text);
		toast('Invite copied');
	},
	manage: mid => {
		const m = state.members.find(x => x.id === mid);
		sheet(`<form data-form="rename" data-id="${esc(mid)}" class="stack"><h2>${esc(m.name)}</h2>
			<label>Name<input name="name" value="${esc(m.name)}" maxlength="24" required></label>
			<button type="submit" class="big">Save</button></form>
			<div class="stack">${state.me.organiser ? `${btn('organiser', m.organiser ? 'Make a member' : 'Make an organiser', 'big plain', mid)}${mid === state.me.id ? '' : btn('remove', 'Remove from group', 'big danger', mid)}` : ''}
			${btn('close', 'Close', 'link')}</div>`);
	},
	organiser: async mid => call('members/organiser', { id: mid, organiser: !state.members.find(m => m.id === mid).organiser }),
	remove: async mid => {
		const m = state.members.find(x => x.id === mid);
		sheet(`<div class="stack"><h2>Remove ${esc(m.name)}?</h2>${btn('remove-yes', 'Remove', 'big danger', mid)}${btn('close', 'Cancel', 'link')}</div>`);
	},
	'remove-yes': async mid => call('members/remove', { id: mid }),
	close: () => sheet(),
	leave: () => sheet(`<div class="stack"><h2>Leave this group?</h2><p class="hint">It leaves this phone only. You can rejoin with the code.</p>${btn('leave-yes', 'Leave', 'big danger')}${btn('close', 'Cancel', 'link')}</div>`),
	'leave-yes': () => {
		forget(id());
		sheet();
		go('');
	},
};

export const forms = {
	'add-member': ({ name }) => call('members/add', { name }),
	rename: ({ name }, form) => call('members/rename', { id: form.dataset.id, name }),
};
