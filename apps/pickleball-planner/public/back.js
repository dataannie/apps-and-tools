import { $ } from './ui.js';
import { app, joining } from './state.js';
import { at } from './calendar.js';
import { hideCalendar } from './session-form.js';
import { leaveFull } from './host-full.js';
import { address } from './links.js';

/* The phone's back button. Each open layer (a session or tab, its courts or stats, full screen, a form, then a calendar or clock) has one
   entry in the browser's history, so Back closes the top layer instead of leaving the app. The address follows the page
   that is open, so it can be shared. */
let depth = 0, ours = false, timer;

const calendar = () => $('form').open && at.box;
const layers = () => ((app.S?.me || app.S?.admin) && (app.step || app.open || app.tab !== 'sessions') ? 1 : 0)
	+ (app.hosting || (app.open && app.tab !== 'sessions') ? 1 : 0) + (app.full ? 1 : 0)
	+ ($('form').open || $('menu').open ? 1 : 0) + ($('clock').open || calendar() ? 1 : 0);

function closeTop() {
	if ($('clock').open) return $('clock').close();
	if (calendar()) return hideCalendar();
	if ($('form').open) return $('form').close();
	if ($('menu').open) return $('menu').close();
	if (joining()) app.step = '';
	else if (app.full) return leaveFull();
	else if (app.hosting) app.hosting = '';
	else if (app.tab !== 'sessions') app.tab = 'sessions';
	else app.open = '';
	app.render();
	scrollTo(0, 0);
}

/* Match the history to the layers that are open. ours marks a step back made here, not by the person. */
function sync() {
	// Without a state, a link was just opened and the page is about to load again
	if (ours || !history.state) return;
	const n = layers();
	if (n > depth) while (depth < n) history.pushState({ depth: ++depth }, '');
	else if (n < depth) {
		ours = true;
		history.go(n - depth);
		depth = n;
		// In case the browser never reports the step
		timer = setTimeout(() => (ours = false), 600);
		return;
	}
	// Someone who hasn't joined yet keeps the link they came with
	const hash = app.S?.me || app.S?.admin ? address() : location.hash;
	if (hash !== location.hash) history.replaceState({ depth }, '', location.pathname + hash);
}

export function start() {
	depth = history.state?.depth ?? 0;
	history.replaceState({ depth }, '');
	const soon = () => setTimeout(sync, 0);
	addEventListener('popstate', e => {
		if (!e.state) return location.reload();
		const now = e.state.depth;
		if (ours) {
			ours = false;
			clearTimeout(timer);
			depth = now;
		} else {
			const steps = depth - now;
			depth = now;
			for (let i = 0; i < steps; i++) closeTop();
		}
		soon();
	});
	document.addEventListener('click', soon);
	const watch = new MutationObserver(soon);
	for (const id of ['form', 'menu', 'clock']) watch.observe($(id), { attributes: true, attributeFilter: ['open'] });
	watch.observe($('app'), { childList: true });
	// Some phones close a form themselves when Back is pressed. An open calendar goes first.
	$('form').addEventListener('cancel', e => {
		if (!calendar() || !e.cancelable) return;
		e.preventDefault();
		hideCalendar();
	});
	soon();
}
