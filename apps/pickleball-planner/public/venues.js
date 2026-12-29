import { btn, esc, toast } from './ui.js';
import { icon } from './icons.js';
import { app, send } from './state.js';
import { placeBox } from './places.js';
import { section } from './stats-table.js';
import { box, number, openForm, removeButton, saveForm, secondTap, values } from './form.js';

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
function bookingLink(text) {
	const email = /^[^\s@/:?]+@[^\s@/:?]+\.[^\s@/:?]+$/.test(text), site = /^(https?:\/\/)?[^\s@/:]+\.[^\s@/:]+([/?#:]\S*)?$/i.test(text);
	if (!email && !site) return esc(text);
	const to = email ? 'mailto:' + text : /^https?:/i.test(text) ? text : 'https://' + text;
	return `<a class="map play-at" href="${esc(to)}" ${email ? '' : 'target="_blank" rel="noopener"'}>${icon(email ? 'mail' : 'book')}<u>${email ? 'Email to book' : 'Book online'}</u></a>`;
}
/* What is known about a venue, with a label for each. Blank ones are left out. */
const facts = v => [
	['Court hire', `${money(v.rate)} per hour`],
	['Cancelling', v.notice !== null && `${v.notice} hour${v.notice === 1 ? '' : 's'} of notice`], ['Racquet hire', esc(v.racquets)], ['Notes', v.notes && `<span class="lines">${esc(v.notes)}</span>`],
].filter(([, value]) => value).map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');

export function venuesScreen() {
	const cards = app.S.venues.map(v => section('venue-' + v.id, `${esc(v.name)}<span class="under">${icon('pin')}<span>${esc(v.address)}</span></span>`, `<div class="venue-links">${mapTo(v, 'map play-at', `${icon('map')}<u>Open map</u>`)}${v.booking && bookingLink(v.booking)}</div>
		<dl class="facts">${facts(v)}</dl>
		<div class="row">${btn('venue', 'Edit', 'grow', v.id, `Edit ${v.name}`)}${removeButton('archive', v.id, v.name)}</div>`)).join('');
	return `${btn('venue', 'Add a venue', 'go')}${cards || '<p class="soft">No venues yet</p>'}`;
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
		openForm('venue', id ? 'Edit venue' : 'Add a venue', `${placeBox('name', v.name)}
			${box('address', 'Address', v.address, 'autocomplete="off" maxlength="120"')}
			<div class="pair">${number('rate', '$ per court hour', v.rate)}${noticeBox('notice', v.notice)}</div>
			${box('booking', 'Booking website or email', v.booking, 'type="email" autocomplete="off" maxlength="300"')}
			${box('racquets', 'Racquet hire', v.racquets, 'autocomplete="off" maxlength="120"')}
			<label>Notes<textarea name="notes" rows="3" autocomplete="off" maxlength="1000">${esc(v.notes)}</textarea></label>`);
	},
	archive: async id => {
		if (!secondTap(id)) return;
		const { name } = venue(id);
		if (await send('venues/archive', { id })) toast(`${name} removed`);
		app.render();
	},
};
export const forms = {
	venue: () => {
		const v = values();
		return saveForm('venues/save', { ...v, id: editing }, editing ? 'Saved' : `${v.name.trim()} added`);
	},
};
