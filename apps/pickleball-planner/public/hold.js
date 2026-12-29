import { copy } from './share.js';

/* Buttons with the hold class copy something when they are held. texts has a function for each action, which gives what to copy and the message to show. */
const TIME = 500, MOVED = 10;

export function watchHolds(texts, page = document) {
	let held, done = false;
	const textOf = b => texts[b.dataset.a](b.dataset.i);
	const stop = () => {
		clearTimeout(held?.timer);
		held = null;
	};
	page.addEventListener('pointerdown', e => {
		stop();
		done = false;
		const b = e.target.closest('.hold');
		if (!b || e.button || !e.isPrimary) return;
		held = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
			// The page may have been drawn again under the finger
			if (!b.isConnected) return stop();
			done = true;
			held.text = textOf(b);
			held.copied = copy(...held.text, false);
		}, TIME) };
	});
	page.addEventListener('pointermove', e => {
		if (held && !done && Math.hypot(e.clientX - held.x, e.clientY - held.y) > MOVED) stop();
	});
	page.addEventListener('pointercancel', stop);
	page.addEventListener('contextmenu', e => held && e.preventDefault());

	// Some phones only allow copying once the finger lifts, so try again then
	const release = async e => {
		const last = held;
		stop();
		if (!done || !last) return;
		if (e.cancelable) e.preventDefault();
		if (!(await last.copied)) copy(...last.text);
	};
	page.addEventListener('touchend', release, { passive: false });
	page.addEventListener('mouseup', release);
	// Letting go isn't a tap as well
	page.addEventListener('click', e => {
		if (!done || !e.detail) return;
		done = false;
		e.preventDefault();
		e.stopPropagation();
	}, true);

	// With a keyboard, the usual copy keys work on the selected button
	page.addEventListener('copy', e => {
		const b = page.activeElement?.closest('.hold');
		if (!b || String(page.getSelection())) return;
		e.preventDefault();
		copy(...textOf(b));
	});
}
