import { $, btn, esc, toast } from './ui.js';
import { icon } from './icons.js';
import { app, send } from './state.js';
import { placeBox } from './places.js';
import { box, number, openForm, saveForm, values } from './form.js';

const venue = id => app.S.venues.find(v => v.id === id);
export const money = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));

const mapTo = (v, look, inside) => `<a class="${look}" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${v.name}, ${v.address}`)}" target="_blank" rel="noopener">${inside}</a>`;
/* The venue of one time in a vote. Tapping it opens the map. */
export const venueLink = v => mapTo(v, 'map play-at', `${icon('pin')}<u>${esc(v.name)}</u>`);
/* Where a session is, at the top of its page. Tapping the venue opens the map. booked is a session's courts, and
   note is a line under them. */
export const locationCard = (v, booked = '', note = '') => `<div class="location">${mapTo(v, 'at', `<span class="pin">${icon('pin')}</span><span><b>${esc(v.name)}</b> <u>${esc(v.address)}</u></span>`)}
	${booked && `<div class="booked"><span class="pin">${icon('court')}</span><p><b>${booked}</b>${note && `<br>${note}`}</p></div>`}</div>`;

/* Where to book: a website or an email address. Anything else shows as it was typed. */
export function bookingLink(text) {
	const email = /^[^\s@/:?]+@[^\s@/:?]+\.[^\s@/:?]+$/.test(text), site = /^(https?:\/\/)?[^\s@/:]+\.[^\s@/:]+([/?#:]\S*)?$/i.test(text);
	if (!email && !site) return `<span>${esc(text)}</span>`;
	const to = email ? 'mailto:' + text : /^https?:/i.test(text) ? text : 'https://' + text;
	return `<a class="map play-at" href="${esc(to)}" ${email ? '' : 'target="_blank" rel="noopener"'}>${icon(email ? 'mail' : 'book')}<u>${email ? 'Email to book' : 'Book online'}</u></a>`;
}
/* An open venue. Blank details are left out. */
const details = v => `<div class="details" id="venue-${esc(v.id)}"><div class="links">${v.booking && bookingLink(v.booking)}${btn('venue', 'Edit', 'link', v.id, `Edit ${v.name}`)}</div>
	<p>${[`${money(v.rate)} per court hour`, v.notice !== null && `${v.notice} hour${v.notice === 1 ? '' : 's'} of notice to cancel`, v.racquets && `Racquet hire: ${esc(v.racquets)}`, esc(v.notes)].filter(Boolean).join('\n')}</p></div>`;

/* The venues tapped open */
const opened = new Set();
export function venuesScreen() {
	const row = (v, open = opened.has(v.id)) => `<li><div class="top"><h2><button type="button" data-a="venueOpen" data-i="${esc(v.id)}" aria-expanded="${open}">${esc(v.name)}</button></h2>
		${mapTo(v, 'play-at', `${icon('pin')}<u>${esc(v.address)}</u>`)}</div>${open ? details(v) : ''}</li>`;
	return `${btn('venue', 'Add a venue', 'go')}${app.S.venues.length ? `<ul class="venues">${app.S.venues.map(v => row(v)).join('')}</ul>` : '<p class="soft">No venues yet</p>'}`;
}

const noticeBox = (n, value) => number(n, 'Hours of notice', value, 'decimal', 'placeholder="Optional"');
/* The boxes for a new venue inside another form */
export const venueBoxes = v => `${placeBox('newName', v.newName)}
	${box('newAddress', 'Address', v.newAddress, 'autocomplete="off" maxlength="120"')}
	<div class="pair">${number('newRate', '$ per court hour', v.newRate)}${noticeBox('newNotice', v.newNotice)}</div>`;

let editing = '';
export const actions = {
	venue: id => {
		editing = id;
		const v = id ? venue(id) : {};
		openForm('venue', id ? 'Edit venue' : 'Add a venue', `${id && btn('archive', 'Remove', 'link hot remove', id, `Remove ${v.name}`)}${placeBox('name', v.name)}
			${box('address', 'Address', v.address, 'autocomplete="off" maxlength="120"')}
			<div class="pair">${number('rate', '$ per court hour', v.rate)}${noticeBox('notice', v.notice)}</div>
			${box('booking', 'Booking website or email', v.booking, 'type="email" autocomplete="off" maxlength="300"')}
			${box('racquets', 'Racquet hire', v.racquets, 'autocomplete="off" maxlength="120"')}
			<label>Notes<textarea name="notes" rows="3" autocomplete="off" maxlength="1000">${esc(v.notes)}</textarea></label>`);
	},
	venueOpen: id => {
		if (!opened.delete(id)) opened.add(id);
		app.render();
		document.querySelector(`[data-a=venueOpen][data-i="${id}"]`).focus({ preventScroll: true });
	},
	/* Needs a second tap within a few seconds. The form isn't drawn again, so what is typed stays. */
	archive: async id => {
		const button = $('form').querySelector('.remove'), { name } = venue(id);
		if (!button.classList.contains('armed')) {
			const label = (armed, text, what) => {
				button.classList.toggle('armed', armed);
				button.textContent = text;
				button.setAttribute('aria-label', what);
			};
			label(true, 'Remove?', `Tap again to remove ${name}`);
			setTimeout(label, 3500, false, 'Remove', `Remove ${name}`);
			return;
		}
		return saveForm('venues/archive', { id }, `${name} removed`);
	},
};
export const forms = {
	venue: () => {
		const v = values();
		return saveForm('venues/save', { ...v, id: editing }, editing ? 'Saved' : `${v.name.trim()} added`);
	},
};
