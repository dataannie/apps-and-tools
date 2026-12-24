import { $, btn, esc } from './ui.js';
import { api } from './api.js';
import { app } from './state.js';

/* A box for a venue's name that suggests places from Google Maps. n is the box's name, and
   the box for the address has the name in ADDRESS. */
const ADDRESS = { name: 'address', newName: 'newAddress' };
export const placeBox = (n, value = '') => `<div class="place"><label>Name<input name="${n}" data-place value="${esc(value)}" autocomplete="off" maxlength="60"></label>
	<div class="options" id="places" role="group" aria-label="Suggested places"></div></div>`;

let timer, visit = '', latest = 0, found = [];
export function closePlaces() {
	clearTimeout(timer);
	latest++;
	if ($('places')) $('places').innerHTML = '';
}

async function search(typed) {
	const mine = ++latest;
	visit ||= crypto.randomUUID();
	// Without suggestions, the venue is typed by hand
	const { places } = await api('places/suggest', { typed, visit }).catch(() => ({ places: [] }));
	if (mine !== latest || !$('places')) return;
	found = places;
	$('places').innerHTML = places.length ? places.map((p, i) => btn('place', `<b>${esc(p.name)}</b><br><span class="soft">${esc(p.area)}</span>`, '', i)).join('') + '<p class="soft" translate="no">Google Maps</p>' : '';
}

function fill(box, value) {
	box.value = value.slice(0, box.maxLength);
	box.dispatchEvent(new Event('input', { bubbles: true }));
}
export const actions = {
	place: async i => {
		const place = found[i], box = $('form').querySelector('[data-place]'), addressBox = box.form.elements[ADDRESS[box.name]];
		fill(box, place.name);
		closePlaces();
		const { address } = await api('places/address', { id: place.id, visit }).catch(() => ({ address: '' }));
		visit = '';
		// The form may have closed in the meantime
		if (addressBox.isConnected && address) fill(addressBox, address);
	},
};

document.addEventListener('input', e => {
	if (!('place' in (e.target.dataset ?? {})) || !app.S.maps) return;
	clearTimeout(timer);
	const typed = e.target.value.trim();
	if (typed.length < 3) return closePlaces();
	timer = setTimeout(search, 300, typed);
});
document.addEventListener('click', e => {
	if (!e.target.closest('.place')) closePlaces();
});
document.addEventListener('keydown', e => {
	if (e.key !== 'Escape' || !$('places')?.innerHTML) return;
	closePlaces();
	e.preventDefault();
});
