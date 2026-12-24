import { $, btn, esc, toast } from './ui.js';
import { app } from './state.js';
import { linkTo } from './links.js';

/* The buttons at the top of a session or vote */
export const shareButtons = (edit = '') => `<div class="row share">${btn('copyLink', 'Copy link', 'grow')}${edit}</div>`;

/* Copy text, or show it to be copied by hand if the browser won't allow it */
export async function copy(text, done) {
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
	copyLink: () => copy(linkTo(app.open), 'Link copied'),
};
