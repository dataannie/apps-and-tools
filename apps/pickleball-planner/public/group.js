import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';
import { copy } from './share.js';
import { box, openForm, removeButton, saveForm, secondTap, values } from './form.js';

const byName = (a, b) => a.name.localeCompare(b.name);
const member = id => app.S.group.members.find(m => m.id === id);

/* The codes tapped to show. Leaving the tab hides them again. */
const shown = new Set();
export const hideCodes = () => shown.clear();

export function groupScreen() {
	const { codes, members } = app.S.group;
	const code = (which, label) => `<li>${btn('showcode', `${label}: <b>${shown.has(which) ? esc(codes[which]) : '••••••'}</b>`, 'rename', which, shown.has(which) ? '' : `Show ${label.toLowerCase()} code`)}${btn('code', 'Change', 'link', which, `Change ${label.toLowerCase()} code`)}</li>`;
	const remove = m => (m.id === app.S.me.id ? '<span class="x"></span>' : removeButton('remove', m.id, m.name));
	return `<div class="card"><h2>Codes</h2><ul>${code('member', 'Player')}${code('organiser', 'Organiser')}</ul>${btn('invite', 'Copy invite')}</div>
		<div class="card"><h2>Players (${members.length})</h2>${btn('member', 'Add a player', 'go')}
		<ul>${[...members].sort(byName).map(m => `<li>${btn('member', esc(m.name), 'rename', m.id, `Rename ${m.name}`)}
			<label class="tick"><input type="checkbox" data-organiser="${esc(m.id)}" ${m.organiser ? 'checked' : ''}>Organiser</label>${remove(m)}</li>`).join('')}</ul></div>`;
}

/* ---------- forms ---------- */
let editing = {};

/* Removing another organiser, or taking the role away, needs a new organiser code */
function dropForm(id, path, title, save, done) {
	editing = { id, path, done };
	openForm('drop', title, `${box('code', 'New organiser code', '', 'autocomplete="off" autocapitalize="none" maxlength="40"')}
		<p class="hint">Give the new code to the other organisers.</p>`, save);
}

export const actions = {
	shut: () => $('form').close(),
	invite: () => copy(`Join our pickleball group: ${location.origin}\nCode: ${app.S.group.codes.member}`, 'Invite copied'),
	member: id => {
		editing = { id };
		openForm('member', id ? 'Rename player' : 'Add a player', box('name', 'First name or nickname', id ? member(id).name : '', 'autocomplete="off" maxlength="24"'));
	},
	showcode: which => {
		if (!shown.delete(which)) shown.add(which);
		app.render();
	},
	code: which => {
		editing = { which };
		openForm('newcode', `Change ${which === 'member' ? 'player' : which} code`, box('code', 'New code', '', 'autocomplete="off" autocapitalize="none" maxlength="40"'), 'Change code');
	},
	remove: async id => {
		const { name, organiser } = member(id);
		if (organiser) return dropForm(id, 'members/remove', `Remove ${esc(name)}`, 'Remove', `${name} removed`);
		if (!secondTap(id)) return;
		if (await send('members/remove', { id })) toast(`${name} removed`);
		app.render();
	},
};

export const forms = {
	member: () => {
		const { id } = editing, { name } = values();
		if (!name.trim()) return toast('Add a name');
		return saveForm(id ? 'members/rename' : 'members/add', { id, name }, id ? 'Saved' : `${name.trim()} added`);
	},
	drop: () => {
		const { id, path, done } = editing, { code } = values();
		return code.trim() ? saveForm(path, { id, code, organiser: false }, done) : toast('Add a new organiser code');
	},
	newcode: () => saveForm('codes', { which: editing.which, ...values() }, 'Code changed'),
};

document.addEventListener('change', async e => {
	const id = e.target.dataset.organiser;
	if (!id) return;
	const { name } = member(id), organiser = e.target.checked;
	if (!organiser && id !== app.S.me.id) {
		// The tick stays until the new code is saved
		e.target.checked = true;
		return dropForm(id, 'members/organiser', `Make ${esc(name)} a player`, 'Save', `${name} is no longer an organiser`);
	}
	if (await send('members/organiser', { id, organiser })) toast(`${name} is ${organiser ? 'now' : 'no longer'} an organiser`);
	if (!app.S.group) app.tab = 'sessions';
	app.render();
});
