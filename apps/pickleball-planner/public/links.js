import { toast } from './ui.js';
import { app } from './state.js';

/* Each session and vote has its own link. The part after # never reaches the server. */
export const linkTo = id => `${location.origin}/#session-${id}`;

/* Open the session in the address, once this person has picked a name. Until then the address keeps it. */
export function follow() {
	const id = /^#session-([\w-]+)$/.exec(location.hash)?.[1];
	if (!id || !app.S?.me) return;
	history.replaceState(history.state, '', location.pathname);
	app.step = '';
	app.tab = 'sessions';
	app.open = [...app.S.sessions, ...app.S.votes].some(s => s.id === id) ? id : '';
	app.render();
	scrollTo(0, 0);
	if (!app.open) toast('That session is no longer listed');
}

// A link tapped while the app is already open. Loading again also gets a session added since.
addEventListener('hashchange', () => {
	if (location.hash.startsWith('#session-')) location.reload();
});
