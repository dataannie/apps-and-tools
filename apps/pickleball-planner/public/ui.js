export const $ = id => document.getElementById(id);

export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* A button that runs the action named a, with the value i */
export const btn = (a, text, cls = '', i = '', label = '') =>
	`<button type="button" data-a="${a}" class="${cls}" data-i="${esc(i)}"${label && ` aria-label="${esc(label)}"`}>${text}</button>`;

/* A status label */
export const pill = (text, cls = '') => `<span class="pill ${cls}">${text}</span>`;

/* A short message. Showing it as a popover puts it on top of any open form. */
let timer;
export function toast(text) {
	const box = $('toast');
	clearTimeout(timer);
	hide(box);
	box.showPopover?.();
	box.textContent = text;
	timer = setTimeout(hide, 4200, box);
}
function hide(box) {
	box.textContent = '';
	box.hidePopover?.();
}

/* Names that start with what is typed, in alphabetical order. add is the name to offer when none matches exactly. */
export function search(names, typed) {
	const raw = typed.trim().replace(/\s+/g, ' '), q = raw.toLowerCase();
	const list = names.filter(n => n.name.toLowerCase().startsWith(q)).sort((a, b) => a.name.localeCompare(b.name));
	return { list, add: raw && !names.some(n => n.name.toLowerCase() === q) ? raw : '' };
}
