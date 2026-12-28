import { api } from './api.js';
import { toast } from './ui.js';

/* S is what the server last sent: S.role is the code that was used, S.me the name picked, S.names the
   names it can pick from, S.in the group that is open, as { id, name }, and S.group the Group tab. The super admin has S.admin,
   S.groups on the Groups page, and S.me.outside in a group where they haven't picked a player's name. step is the join step shown over a tab: '', 'code', 'name' or 'groups'.
   open is the id of the session or vote being looked at. hosting is the id of the hosted session being looked at,
   and full is whether it fills the screen. statsFor is the hosted session the Stats tab is for, or '' for all of them,
   statsOf is 'mine' or 'everyone', and statsAs is the player an organiser is viewing My stats as, or '' for themselves.
   Opening My stats from a session keeps open set, so Back returns to it. */
export const app = { S: null, step: '', tab: 'sessions', open: '', hosting: '', full: false, statsFor: '', statsAs: '', statsOf: 'mine', render() {} };

export const memberView = () => localStorage.getItem('view') === 'member';
export const organiser = () => app.S.role === 'organiser' && !memberView();
const statsPath = () => (organiser() && app.statsOf === 'everyone' ? `stats?${new URLSearchParams({ session: app.statsFor })}` : `stats/mine${organiser() && app.statsAs ? `?${new URLSearchParams({ player: app.statsAs })}` : ''}`);
/* What to ask the server for on each tab */
export const dataFor = tab => ({ group: 'group', stats: statsPath() })[tab] ?? 'me';
export const joining = () => (!app.S.role ? 'code' : app.S.me ? app.step : app.S.admin ? 'groups' : 'name');

/* Ask the server for something and keep its reply. Returns false, with a message, if it refuses.
   Changes are sent one at a time, so a double tap counts once. */
let busy = false;
export async function send(path, body) {
	if (busy) return false;
	busy = true;
	try {
		app.S = await api(path, body);
		return true;
	} catch (err) {
		toast(err.message);
		// The code changed, or this person is no longer an organiser
		if (app.S?.me && [401, 403, 412].includes(err.status)) await refresh();
		return false;
	} finally {
		busy = false;
	}
}

/* Someone coming back to the page sees what changed while they were away. Open forms are left alone. */
document.addEventListener('visibilitychange', async () => {
	if (document.hidden || busy || !app.S?.me || joining() || document.querySelector('dialog[open]')) return;
	busy = true;
	try {
		app.S = await api(dataFor(app.tab));
		app.render();
	} catch (err) {
		// Otherwise, the next tap says what is wrong
		if (err.status === 412) await refresh();
	} finally {
		busy = false;
	}
});

async function refresh() {
	try {
		app.S = await api('me');
	} catch {
		return;
	}
	app.tab = 'sessions';
	app.hosting = '';
	app.full = false;
	for (const d of document.querySelectorAll('dialog[open]')) d.close();
	app.render();
}
