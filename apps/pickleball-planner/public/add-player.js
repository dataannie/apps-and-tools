import { $, search, toast } from './ui.js';
import { app, organiser } from './state.js';
import { closeList, combo, lists } from './combo.js';
import { openForm, saveForm } from './form.js';

/* The form for adding players. who is what gets sent for the option picked: a guest, a member or a new name. */
let who = null;
const session = () => app.S.sessions.find(s => s.id === app.open);

lists.add = typed => {
	const s = session(), signedUp = id => [...s.players, ...s.pending].some(p => p.id === id && !p.guest);
	const { list, add } = search(app.S.members, typed), guest = signedUp(app.S.me.id) && 'guest'.startsWith(typed.trim().toLowerCase());
	return [
		...(guest ? [{ text: 'Guest (you pay)', a: 'who', i: 'guest' }] : []),
		...list.filter(n => !signedUp(n.id)).map(n => ({ text: n.name, a: 'who', i: 'member:' + n.id })),
		...(add && organiser() ? [{ text: `Add "${add}"`, a: 'who', i: 'name:' + add, fresh: true }] : []),
		...(typed.trim() ? list.filter(n => signedUp(n.id)).map(n => ({ text: `${n.name} is already signed up`, note: true })) : []),
	];
};

export const actions = {
	addPlayer: () => {
		who = null;
		openForm('player', 'Add other players', combo('add', 'Player'), 'Add');
	},
	who: i => {
		const at = i.indexOf(':'), kind = at < 0 ? i : i.slice(0, at), value = i.slice(at + 1);
		who = kind === 'guest' ? { guest: true } : { [kind]: value };
		$('name').value = kind === 'guest' ? 'Guest (you pay)' : kind === 'member' ? app.S.members.find(n => n.id === value).name : value;
		closeList();
	},
};
export const forms = {
	player: async () => {
		if (!who) {
			// Nothing was tapped in the list, so go by what is typed
			const typed = $('name').value.trim(), found = lists.add(typed), known = found.filter(o => !o.fresh && !o.note);
			const exact = known.find(o => o.text.toLowerCase() === typed.toLowerCase()), fresh = found.find(o => o.fresh), note = found.find(o => o.note);
			const pick = exact ?? (known.length ? null : fresh);
			if (!pick) return toast(!typed || known.length ? 'Choose a player' : note ? note.text : 'Ask an organiser to add them to the group');
			actions.who(pick.i);
		}
		const name = who.guest ? 'Your guest' : $('name').value;
		await saveForm('players/add', { session: app.open, ...who }, () => `${name} is ${app.S.saved === 'in' ? 'in' : 'pending'}`);
	},
};
// Typing again clears the choice
$('form').addEventListener('input', e => {
	if (e.target.id === 'name') who = null;
});
