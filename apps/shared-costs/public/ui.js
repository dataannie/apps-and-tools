export const $ = id => document.getElementById(id);

export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* A button that runs the action named a, with the value i */
export const btn = (a, text, cls = '', i = '', label = '') =>
	`<button type="button" data-a="${a}" class="${cls}" data-i="${esc(i)}"${label && ` aria-label="${esc(label)}"`}>${text}</button>`;

/* A short message. Showing it as a popover puts it on top of anything else. */
let timer;
export function toast(text) {
	const box = $('toast');
	clearTimeout(timer);
	box.showPopover?.();
	box.textContent = text;
	timer = setTimeout(() => {
		box.textContent = '';
		box.hidePopover?.();
	}, 4200);
}

/* A panel over the page. Closing it, or calling sheet() with no html, dismisses it. */
export function sheet(html) {
	const box = $('sheet');
	if (!html) return box.open && box.close();
	box.innerHTML = html;
	if (!box.open) box.showModal();
}
