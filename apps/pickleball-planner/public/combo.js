import { $, btn, esc } from './ui.js';

/* A search box with a drop-down list. Only one shows at a time.
   lists has a function for each kind of list. It takes what is typed and returns the options as
   { text, a, i }, where a tap runs the action a with the value i. fresh marks an option that adds a new name.
   note marks a line that can't be tapped, and goes last. */
export const lists = {};

/* With many, picking a name keeps the list open for the next one */
export const combo = (kind, label, many = false) => `<div class="combo"><label for="name">${label}</label>
	<div class="arrow"><input id="name" data-list="${kind}" ${many ? 'data-many' : ''} maxlength="24" role="combobox" aria-expanded="false" aria-controls="names" autocomplete="off" placeholder="Search"></div>
	<div class="options" id="names"></div></div>`;

const typed = () => $('name').value.trim().toLowerCase();
const lines = () => lists[$('name').dataset.list]($('name').value);
const options = () => lines().filter(o => !o.note);

export function draw() {
	$('names').innerHTML = lines().map(o => (o.note ? `<p class="soft">${esc(o.text)}</p>` : btn(o.a, esc(o.text), '', o.i))).join('') || `<p class="soft">${typed() ? 'No match' : 'Type a name'}</p>`;
	$('name').setAttribute('aria-expanded', 'true');
}
export function closeList() {
	if (!$('names')) return;
	$('names').innerHTML = '';
	$('name').setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', e => {
	if (e.target.id === 'name') draw();
	// A name that was just picked has already gone from the list
	else if (e.target.isConnected && !e.target.closest('.combo')) closeList();
});
for (const event of ['focusin', 'input']) document.addEventListener(event, e => {
	if (e.target.id === 'name') draw();
});
document.addEventListener('keydown', e => {
	if (!e.target.closest('.combo')) return;
	const list = [...$('names').querySelectorAll('button')], i = list.indexOf(e.target);
	if (e.key === 'ArrowDown') list[Math.min(i + 1, list.length - 1)]?.focus();
	else if (e.key === 'ArrowUp' && i >= 0) (list[i - 1] ?? $('name')).focus();
	else if (e.key === 'Escape' && list.length) closeList();
	else if (e.key === 'Enter' && e.target.id === 'name' && list.length) {
		// Enter picks an exact match, or the only name left
		const found = options(), known = found.filter(o => !o.fresh);
		const at = found.findIndex(o => !o.fresh && o.text.toLowerCase() === typed());
		if (at >= 0) list[at].click();
		else if (typed() && known.length === 1) list[found.indexOf(known[0])].click();
		else if (typed() && !known.length && found.length && 'many' in e.target.dataset) list[0].click();
		// A form can use what is typed
		else if (e.target.form) return;
	} else return;
	e.preventDefault();
});
