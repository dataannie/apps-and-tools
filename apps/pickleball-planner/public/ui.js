export const $ = id => document.getElementById(id);

export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* A button that runs the action named a */
export const btn = (a, text, cls = '') => `<button type="button" data-a="${a}" class="${cls}">${text}</button>`;

let timer;
export function toast(text) {
	$('toast').textContent = text;
	clearTimeout(timer);
	timer = setTimeout(() => ($('toast').textContent = ''), 4200);
}

/* Names that start with what is typed, in alphabetical order. add is the name to offer when none matches exactly. */
export function search(names, typed) {
	const raw = typed.trim().replace(/\s+/g, ' '), q = raw.toLowerCase();
	const list = names.filter(n => n.name.toLowerCase().startsWith(q)).sort((a, b) => a.name.localeCompare(b.name));
	return { list, add: raw && !names.some(n => n.name.toLowerCase() === q) ? raw : '' };
}
