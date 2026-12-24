import { $, btn, esc, search, toast } from './ui.js';
import { app, organiser, send } from './state.js';
import { closeList, combo, draw, lists } from './combo.js';
import { openForm, saveForm } from './form.js';

/* The form for adding players. picks has { i, text } for each option picked, where i is guest, member:id or
   name:new name. Organisers can pick several, and members pick one. */
let picks = [], adding = false;
const session = () => app.S.sessions.find(s => s.id === app.open);
const GUEST = 'Guest (you pay)';
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

lists.add = typed => {
	const s = session(), signedUp = id => [...s.players, ...s.pending].some(p => p.id === id && !p.guest);
	const picked = name => organiser() && picks.some(p => p.i !== 'guest' && same(p.text, name));
	const { list, add } = search(app.S.members, typed), guest = signedUp(app.S.me.id) && 'guest'.startsWith(typed.trim().toLowerCase());
	const taken = [...list.filter(n => signedUp(n.id)).map(n => `${n.name} is already signed up`), ...picks.filter(p => picked(p.text) && same(p.text, typed.trim())).map(p => `${p.text} is already picked`)];
	return [
		...(guest ? [{ text: GUEST, a: 'who', i: 'guest' }] : []),
		...list.filter(n => !signedUp(n.id) && !picked(n.name)).map(n => ({ text: n.name, a: 'who', i: 'member:' + n.id })),
		...(add && !picked(add) ? [{ text: `Add "${add}"`, a: 'who', i: 'name:' + add, fresh: true }] : []),
		...(typed.trim() ? taken.map(text => ({ text, note: true })) : []),
	];
};

const label = i => (i === 'guest' ? GUEST : i.startsWith('name:') ? i.slice(5) : app.S.members.find(n => 'member:' + n.id === i).name);
/* What gets sent for an option */
function details(i) {
	const at = i.indexOf(':');
	return i === 'guest' ? { guest: true } : { [i.slice(0, at)]: i.slice(at + 1) };
}

/* The names picked so far. A tap takes one off. */
function drawPicks() {
	$('picked').innerHTML = picks.map((p, n) => btn('unpick', `${esc(p.text)} &#10005;`, '', n, `Take off ${p.text}`)).join('');
	$('form').querySelector('.foot .go').textContent = picks.length ? `Add ${picks.length}` : 'Add';
}

export const actions = {
	addPlayer: () => {
		picks = [];
		openForm('player', 'Add other players', combo('add', organiser() ? 'Players' : 'Player', organiser()) + (organiser() ? '<div class="picks" id="picked"></div>' : ''), 'Add');
	},
	who: i => {
		if (adding) return;
		const pick = { i, text: label(i) };
		if (!organiser()) {
			picks = [pick];
			$('name').value = pick.text;
			return closeList();
		}
		picks.push(pick);
		$('name').value = '';
		drawPicks();
		draw();
		// The button tapped is gone, so go to the next one. Leave the keyboard as it is.
		if (document.activeElement !== $('name')) $('names').querySelector('button')?.focus({ preventScroll: true });
	},
	unpick: n => {
		if (adding) return;
		picks.splice(n, 1);
		drawPicks();
		if ($('names').innerHTML) draw();
	},
};

/* Pick what is typed, if nothing was tapped in the list. Returns false, with a message, if it isn't clear who that is. */
function pickTyped() {
	const typed = $('name').value.trim();
	if (organiser() ? !typed && picks.length : picks.length) return true;
	const found = lists.add(typed), known = found.filter(o => !o.fresh && !o.note);
	const exact = known.find(o => same(o.text, typed)), fresh = found.find(o => o.fresh), note = found.find(o => o.note);
	const pick = exact ?? (known.length ? null : fresh);
	if (pick) actions.who(pick.i);
	else toast(note && !known.length ? note.text : 'Choose a player');
	return !!pick;
}

export const forms = {
	player: async () => {
		if (adding || !pickTyped()) return;
		const isIn = () => (app.S.saved === 'in' ? 'in' : 'pending');
		if (picks.length === 1) {
			const [{ i, text }] = picks;
			return saveForm('players/add', { session: app.open, ...details(i) }, () => `${i === 'guest' ? 'Your guest' : text} is ${isIn()}`);
		}
		// Add them one by one, so they sign up in the order they were picked. If one is refused, the rest stay picked. Closing the form stops it.
		let added = 0, pending = 0;
		adding = true;
		closeList();
		while (picks.length && $('form').open && await send('players/add', { session: app.open, ...details(picks[0].i) })) {
			added++;
			if (isIn() === 'pending') pending++;
			picks.shift();
			drawPicks();
		}
		adding = false;
		app.render();
		if (picks.length && $('form').open) return;
		$('form').close();
		if (added) toast(`${added} added${pending ? `, ${pending} pending` : ''}`);
	},
};
// Typing again clears a member's choice
$('form').addEventListener('input', e => {
	if (e.target.id === 'name' && !organiser()) picks = [];
});
