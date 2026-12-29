import { $, btn, esc, toast } from './ui.js';
import { app, organiser } from './state.js';
import { openForm } from './form.js';
import { linkTo } from './links.js';
import { choices, message } from './messages.js';

const current = () => [...app.S.sessions, ...app.S.votes].find(s => s.id === app.open);

/* The title of a session or vote, with its Edit link on the right */
export const heading = (title, edit) => `<div class="heading"><h1>${title}</h1>${edit}</div>`;

/* The row of buttons at the top of a session or vote */
export const shareButtons = (kinds, calendar = '') => `<div class="share">${btn('copyLink', 'Copy link')}${organiser() && kinds.length ? btn('message', 'Message') : ''}${calendar}</div>`;

/* Copy text, or show it to be copied by hand if the browser won't allow it. Gives whether it was copied. */
export async function copy(text, done, byHand = true) {
	try {
		await navigator.clipboard.writeText(text);
		toast(done);
		return true;
	} catch {
		if (!byHand) return false;
		$('form').innerHTML = `<div class="stack"><h2 id="form-title">Copy this text</h2><textarea id="value" rows="4" readonly aria-label="Text to copy">${esc(text)}</textarea>${btn('shut', 'Close')}</div>`;
		$('form').showModal();
		$('value').select();
		return false;
	}
}

/* Show a message for the group chat, which can be changed before copying it */
export function offer(kind, x = current()) {
	openForm('message', 'Group chat message', `<textarea name="message" rows="8" aria-label="Message">${esc(message(kind, x, linkTo(x.id)))}</textarea>`, 'Copy', { keep: 'Close' });
}

const NAMES = { on: 'Session details', spot: 'Open spot', pay: 'Still to pay', off: 'Cancellation', cost: 'Cost per person' };
export const actions = {
	copyLink: () => copy(linkTo(app.open), 'Link copied'),
	message: () => {
		const x = current(), kinds = x.times ? ['vote'] : choices(x);
		if (kinds.length === 1) return offer(kinds[0]);
		$('form').innerHTML = `<div class="stack"><h2 id="form-title">Message</h2>${kinds.map(k => btn('offer', NAMES[k], '', k)).join('')}${btn('shut', 'Cancel')}</div>`;
		$('form').showModal();
	},
	offer: kind => offer(kind),
};
export const forms = {
	message: async () => {
		const text = $('form').querySelector('textarea');
		try {
			await navigator.clipboard.writeText(text.value);
			$('form').close();
			toast('Copied');
		} catch {
			text.select();
			toast('Copy blocked. Copy the selected text.');
		}
	},
};
