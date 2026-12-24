import { $, btn, esc, toast } from './ui.js';
import { app, send } from './state.js';

const byName = (a, b) => a.name.localeCompare(b.name);
const member = id => app.S.group.members.find(m => m.id === id);

/* Remove buttons need a second tap within a few seconds */
let armed = '', timer;
function disarm() {
	clearTimeout(timer);
	armed = '';
}

export function groupScreen() {
	const { codes, members } = app.S.group;
	const code = (which, label) => `<li><span>${label}: <b>${esc(codes[which])}</b></span>${btn('code', 'Change', 'link', which, `Change ${label.toLowerCase()} code`)}</li>`;
	const remove = m => m.id === app.S.me.id ? '<span class="x"></span>'
		: armed === m.id ? btn('remove', 'Remove?', 'x armed', m.id, `Tap again to remove ${m.name}`) : btn('remove', '&#10005;', 'x', m.id, `Remove ${m.name}`);
	return `<div class="card"><h2>Codes</h2><ul>${code('member', 'Member')}${code('organiser', 'Organiser')}</ul>${btn('invite', 'Copy invite')}</div>
		<div class="card"><h2>Members (${members.length})</h2>${btn('member', 'Add a member', 'go')}
		<ul>${[...members].sort(byName).map(m => `<li>${btn('member', esc(m.name), 'rename', m.id, `Rename ${m.name}`)}
			<label class="tick"><input type="checkbox" data-organiser="${esc(m.id)}" ${m.organiser ? 'checked' : ''}>Organiser</label>${remove(m)}</li>`).join('')}</ul></div>`;
}

/* ---------- forms ---------- */
let editing = {};
function open(form, title, label, value, save, limit) {
	$('form').innerHTML = `<form data-f="${form}"><h2>${title}</h2><label>${label}<input id="value" autocomplete="off" maxlength="${limit}" value="${esc(value)}"></label>
		<div class="row">${btn('shut', 'Cancel', 'grow')}<button class="go grow">${save}</button></div></form>`;
	$('form').showModal();
	// Leave the keyboard closed until the box is tapped
	$('form').focus();
}

async function save(path, body, done) {
	if (!(await send(path, body))) return;
	$('form').close();
	app.render();
	toast(done);
}

async function copy(text, done) {
	try {
		await navigator.clipboard.writeText(text);
		toast(done);
	} catch {
		$('form').innerHTML = `<div class="stack"><h2>Copy this text</h2><textarea id="value" rows="4" readonly aria-label="Text to copy">${esc(text)}</textarea>${btn('shut', 'Close')}</div>`;
		$('form').showModal();
		$('value').select();
	}
}

export const actions = {
	shut: () => $('form').close(),
	invite: () => copy(`Join our pickleball group: ${location.origin}\nCode: ${app.S.group.codes.member}`, 'Invite copied'),
	member: id => {
		editing = { id };
		open('member', id ? 'Rename member' : 'Add a member', 'First name or nickname', id ? member(id).name : '', 'Save', 24);
	},
	code: which => {
		editing = { which };
		open('newcode', `Change ${which} code`, 'Code', app.S.group.codes[which], 'Change code', 40);
	},
	remove: async id => {
		if (armed !== id) {
			disarm();
			armed = id;
			timer = setTimeout(() => {
				disarm();
				if (app.tab === 'group' && app.S.group) app.render();
			}, 3500);
			return app.render();
		}
		const { name } = member(id);
		disarm();
		if (await send('members/remove', { id })) toast(`${name} removed`);
		app.render();
	},
};

export const forms = {
	member: () => {
		const { id } = editing, name = $('value').value;
		if (!name.trim()) return toast('Add a name');
		return save(id ? 'members/rename' : 'members/add', { id, name }, id ? 'Saved' : `${name.trim()} added`);
	},
	newcode: () => save('codes', { which: editing.which, code: $('value').value }, 'Code changed'),
};

document.addEventListener('change', async e => {
	const id = e.target.dataset.organiser;
	if (!id) return;
	const { name } = member(id), organiser = e.target.checked;
	if (await send('members/organiser', { id, organiser })) toast(`${name} is ${organiser ? 'now' : 'no longer'} an organiser`);
	if (!app.S.group) app.tab = 'sessions';
	app.render();
});
