import { btn, esc, toast } from './ui.js';
import { icon } from './icons.js';
import { app, send } from './state.js';
import { placeBox } from './places.js';
import { box, number, openForm, removeButton, saveForm, secondTap, values } from './form.js';

const venue = id => app.S.venues.find(v => v.id === id);
export const money = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));

const mapTo = (v, look, inside) => `<a class="${look}" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${v.name}, ${v.address}`)}" target="_blank" rel="noopener">${inside}</a>`;
const mapLink = v => mapTo(v, 'map', esc(v.address));
/* The venue of one time in a vote. Tapping it opens the map. */
export const venueLink = v => mapTo(v, 'map play-at', `${icon('pin')}<u>${esc(v.name)}</u>`);
/* Where a session is, at the top of its page. Tapping the venue opens the map. booked is a session's courts, and
   note is a line under them. */
export const locationCard = (v, booked = '', note = '') => `<div class="location">${mapTo(v, 'at', `<span class="pin">${icon('pin')}</span><span><b>${esc(v.name)}</b> <u>${esc(v.address)}</u></span>`)}
	${booked && `<div class="booked"><span class="pin">${icon('court')}</span><p><b>${booked}</b>${note && `<br>${note}`}</p></div>`}</div>`;

export function venuesScreen() {
	const list = app.S.venues.map(v => `<li><span class="grow"><b>${esc(v.name)}</b><br>${mapLink(v)}<br>
		<span class="soft">${money(v.rate)} per court hour${v.notice === null ? '' : `<br>${v.notice} hour${v.notice === 1 ? '' : 's'} of notice to cancel`}</span></span>
		${btn('venue', 'Edit', '', v.id, `Edit ${v.name}`)}${removeButton('archive', v.id, v.name)}</li>`).join('');
	return `<div class="card"><h2>Saved venues</h2>${btn('venue', 'Add a venue', 'go')}${list ? `<ul class="tall">${list}</ul>` : '<p class="soft">No venues yet</p>'}</div>`;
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
			<div class="pair">${number('rate', '$ per court hour', v.rate)}${noticeBox('notice', v.notice)}</div>`);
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
