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

/* Ask the server for something and keep its reply. Returns false, with a message, if it refuses. A form that shows its own
   message gives fail, and stays as it is.
   Changes are sent one at a time, so a double tap counts once. */
let busy = false;
/* How many times the server has been asked, so an older reply never replaces a newer one */
let asks = 0;
export const sending = () => busy;
export async function send(path, body, fail) {
	if (busy) return false;
	busy = true;
	asks++;
	try {
		app.S = await api(path, body);
		return true;
	} catch (err) {
		if (fail) {
			fail(err.message);
			return false;
		}
		toast(err.message);
		// The code changed, or this person is no longer an organiser
		if (app.S?.me && [401, 403, 412].includes(err.status)) await refresh();
		return false;
	} finally {
		busy = false;
	}
}

/* Get the latest for the tab that is open, without holding up a tap. The reply is dropped if anything has been sent since,
   or a form or the join steps are open. Returns the error if the server can't be reached or refuses. */
export async function update() {
	if (busy) return;
	const ask = ++asks, tab = app.tab, was = JSON.stringify(app.S), late = () => ask !== asks || tab !== app.tab || away();
	try {
		const next = await api(dataFor(tab));
		if (late() || JSON.stringify(next) === was) return;
		app.S = next;
		app.render();
	} catch (err) {
		if (late()) return;
		if (err.status === 412) await refresh();
		return err;
	}
}
const away = () => !app.S?.me || !!joining() || !!document.querySelector('dialog[open]');

/* Someone coming back to the page sees what changed while they were away. Open forms are left alone.
   If it fails, the next tap says what is wrong. */
document.addEventListener('visibilitychange', () => {
	if (!document.hidden && !away()) update();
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
