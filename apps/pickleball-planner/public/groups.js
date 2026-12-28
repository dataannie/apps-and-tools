import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';
import { box, openForm, saveForm, values } from './form.js';
import { copy } from './share.js';
import { follow } from './links.js';
import { plural } from './words.js';

/* The super admin's Groups page. shown has the codes tapped to show, as group:which, and fresh is the group just made. */
const shown = new Set();
let fresh = '', editing = '';
export const hideCodes = () => {
	shown.clear();
	fresh = '';
};
const find = id => app.S.groups.find(g => g.id === id);
const called = g => g.name || 'No name yet';

function card(g) {
	const code = (which, label) => {
		const key = `${g.id}:${which}`, open = shown.has(key);
		return `<li>${btn('groupCode', `${label}: <b>${open ? esc(g.codes[which]) : '••••••'}</b>`, 'rename', key, open ? '' : `Show ${label.toLowerCase()} code for ${called(g)}`)}</li>`;
	};
	return `<div class="card"><div class="ends"><h2>${esc(called(g))}${g.id === fresh ? ' is ready' : ''}</h2>${app.S.in?.id === g.id ? '<span class="pill yes">Open now</span>' : ''}</div>
		<div class="ends"><span class="soft">${plural(g.players, 'player')}, ${plural(g.organisers, 'organiser')}</span>${btn('groupName', 'Rename', 'link', g.id, `Rename ${called(g)}`)}</div>
		<ul>${code('member', 'Player')}${code('organiser', 'Organiser')}</ul>
		${btn('groupInvite', 'Copy organiser invite', g.id === fresh ? 'go' : '', g.id)}${btn('groupOpen', 'Open group', '', g.id, `Open ${called(g)}`)}</div>`;
}

export function groupsScreen() {
	const { groups } = app.S, first = groups.filter(g => g.id === fresh);
	return `${btn('groupNew', 'New group', fresh ? '' : 'go')}${[...first, ...groups.filter(g => g.id !== fresh)].map(card).join('')}${btn('recode', 'Use another code', 'link')}`;
}

const nameForm = (title, name, save) => openForm('group', title, box('name', 'Group name', name, 'autocomplete="off" maxlength="40"'), save);

export const actions = {
	groups: async () => {
		if (!(await send('groups'))) return;
		$('menu').close();
		app.step = 'groups';
		app.render();
		scrollTo(0, 0);
	},
	groupCode: key => {
		if (!shown.delete(key)) shown.add(key);
		app.render();
	},
	groupNew: () => {
		editing = '';
		nameForm('New group', '', 'Create group');
	},
	groupName: id => {
		editing = id;
		nameForm('Rename group', find(id).name, 'Save');
	},
	groupInvite: id => copy(`Your pickleball group is ready: ${location.origin}\nCode: ${find(id).codes.organiser}\nKeep this code for organisers.`, 'Invite copied'),
	groupOpen: async id => {
		const first = !app.S.me, again = app.S.in?.id === id;
		if (!(await send('groups/open', { id }))) return;
		app.step = '';
		if (!again) {
			localStorage.removeItem('view');
			Object.assign(app, { tab: 'sessions', open: '', hosting: '', full: false, statsFor: '', statsAs: '', statsOf: app.S.me.outside ? 'everyone' : 'mine' });
		}
		app.render();
		scrollTo(0, 0);
		if (first) follow();
	},
};
export const forms = {
	group: () => {
		const { name } = values(), id = editing;
		if (!name.trim()) return toast('Add a group name');
		return saveForm(id ? 'groups/rename' : 'groups/create', { id, name }, id ? 'Saved' : 'Group created', () => {
			if (id) return;
			fresh = app.S.saved;
			for (const which of ['member', 'organiser']) shown.add(`${fresh}:${which}`);
		}, () => !id && scrollTo(0, 0));
	},
};
