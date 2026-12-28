import { toast } from './ui.js';
import { app, dataFor, organiser, send } from './state.js';
import { mine, show } from './host-store.js';
import { hostTab, setTab } from './host.js';
import { read, write } from './routes.js';

export const linkTo = id => `${location.origin}/${write({ open: id })}`;

/* The address of the page that is open. Only the hosting phone has tabs. */
export const address = () => write({ ...app, view: app.tab === 'stats' ? (organiser() && app.statsOf === 'everyone' ? 'everyone' : '') : app.full ? 'full' : mine() && hostTab() !== 'rounds' ? hostTab() : '' });

export async function openTab(id) {
	const { statsFor, statsAs } = app;
	Object.assign(app, { statsFor: '', statsAs: '' });
	if (!(await send(dataFor(id)))) {
		Object.assign(app, { statsFor, statsAs });
		return;
	}
	app.tab = id;
	app.open = '';
	app.hosting = '';
	app.render();
	scrollTo(0, 0);
}

/* Open the page in the address, once this person has picked a name. Until then the address keeps it. */
export async function follow() {
	const page = read(location.hash);
	if (!page || !app.S?.me) return;
	app.step = '';
	if (page.tab !== 'sessions') {
		if (!organiser() && (page.tab !== 'stats' || page.view)) return toast('Only organisers can open that page');
		if (page.tab === 'stats') app.statsOf = page.view || 'mine';
		return openTab(page.tab);
	}
	if (page.hosting) {
		setTab(page.view === 'players' || page.view === 'courts' ? page.view : 'rounds');
		app.full = page.view === 'full';
		return show(page.hosting);
	}
	app.open = [...app.S.sessions, ...app.S.votes].some(s => s.id === page.open) ? page.open : '';
	app.render();
	scrollTo(0, 0);
	if (!app.open) toast('That session is no longer listed');
}

// A link opened while the app is already open. back.js marks the app's own steps, so those don't count.
// Loading again also gets a session added since.
addEventListener('hashchange', () => {
	if (!history.state) location.reload();
});
