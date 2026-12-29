import { $, btn, esc, toast } from './ui.js';
import { app, organiser, send } from './state.js';
import { openForm } from './form.js';
import { showDay, showTime, today } from './dates.js';
import { device, forget, mine, offline, show, shown, take } from './host-store.js';
import { hostRounds, watchRounds } from './host-rounds.js';
import { courtsTab, playersTab } from './host-setup.js';

/* Host mode: one organiser's phone runs the session, and everyone else follows along */
const TABS = { players: 'Players', courts: 'Courts', rounds: 'Rounds' };
let tab = 'rounds';

const session = h => app.S.sessions.find(s => s.id === h.session);
const info = id => app.S.hosted.find(h => h.id === id);
export const title = h => (!h?.start ? 'Hosted session' : h.session ? `${showDay(h.start)}, ${showTime(h.start)}` : `Ad hoc session, ${showDay(h.start)}`);
const roundOf = h => (h.rounds ? `Round ${h.rounds}` : 'Not started');

/* ---------- ways in ---------- */
/* spot is where the viewer is in the current round. The card looks like theirs on the courts page. */
const card = (h, spot) => {
	const about = `<b>${title(h)}</b><span>${esc(session(h)?.venue.name ?? `Hosted by ${h.host}`)}</span>`, open = `data-a="hostOpen" data-i="${esc(h.id)}"`;
	if (!spot) return `<button type="button" class="card session" ${open}>${about}<span class="last"><span class="soft">${roundOf(h)}</span><span class="pill ask">See courts</span></span></button>`;
	return `<button type="button" class="card session my-turn ${spot.court ? '' : 'resting'}" ${open}><span class="about">${about}<span>Round ${spot.round}</span></span>
		<span class="spot-now"><b>${spot.court ? "You're on" : "You're"}</b> <b class="big">${esc(spot.court ?? spot.rest)}</b></span></button>`;
};
export function hostedNow() {
	const now = app.S.hosted.filter(h => !h.ended && (!h.start || h.start.startsWith(today())));
	return now.length ? `<h2>On the courts today</h2>${now.map(h => card(h, h.spot)).join('')}` : '';
}
export function hostedPast() {
	const past = app.S.hosted.filter(h => !h.session && h.start && (h.ended || h.start < today())).reverse();
	return past.length ? `<h2>Past ad hoc sessions</h2>${past.map(h => card(h)).join('')}` : '';
}
export function hostButton(s) {
	const h = app.S.hosted.find(x => x.session === s.id);
	if (h) return btn('hostOpen', h.ended ? 'Session ended: see rounds' : `See courts${h.rounds ? `: round ${h.rounds}` : ''}`, h.ended ? '' : 'go', h.id) + (h.played ? btn('myStats', 'My stats', h.ended ? 'go' : '', h.id) : '');
	return organiser() && !s.cancelled ? btn('hostSession', 'Host this session', 'go', s.id) : '';
}

/* ---------- the page ---------- */
export function hostScreen() {
	const now = shown(), state = mine();
	if (!now?.state) return '<p class="soft">Loading</p>';
	if (!state) return `${offline ? '<p class="note">No reception. This may be out of date.</p>' : ''}${watchRounds(now.state)}
		${organiser() ? `<p class="soft">${esc(now.host)} is hosting.</p>${btn('hostTake', 'Host from this phone')}` : ''}`;
	const pick = Object.entries(TABS).map(([id, name]) => `<button type="button" data-a="hostTab" data-i="${id}" class="${tab === id ? 'on' : ''}" aria-pressed="${tab === id}">${name}</button>`).join('');
	return `${state.ended ? '' : `<div class="switch three" role="group" aria-label="Host">${pick}</div>`}
		${offline ? '<p class="note">No reception. Your changes will send later.</p>' : ''}
		${{ rounds: hostRounds, players: playersTab, courts: courtsTab }[state.ended ? 'rounds' : tab](state, info(now.id))}`;
}
export const hostTab = () => tab;
export const setTab = id => { tab = id; };

let starting = false;
async function begin(body) {
	if (starting) return;
	starting = true;
	const ok = await send('hosted/start', { ...body, device: device() });
	starting = false;
	if (!ok) return false;
	tab = 'players';
	await show(app.S.saved);
	return true;
}
export const actions = {
	hostSession: id => begin({ session: id }),
	hostAdHoc: () => begin({}),
	hostClone: async () => {
		// The clone is made from the server's copy
		if (shown().unsaved) return toast('Still saving. Try again.');
		if (await begin({ from: app.hosting })) toast('Session cloned');
	},
	hostOpen: id => {
		tab = 'rounds';
		return show(id);
	},
	hostTab: id => {
		tab = id;
		app.render();
		scrollTo(0, 0);
	},
	hostTake: () => openForm('hostTake', 'Host from this phone?', `<p>${esc(shown().host)} will stop hosting. Any unsent changes are lost.</p>`, 'Host'),
	hostDelete: () => {
		const what = info(app.hosting)?.session ? 'Stop hosting' : 'Delete session';
		openForm('hostDelete', `${what}?`, `<p>This deletes every round and score. It can't be undone.${what === 'Stop hosting' ? ' The session and its players stay.' : ''}</p>`, what, { keep: 'Keep', look: 'hot' });
	},
};
export const forms = {
	hostTake: async () => {
		try {
			await take(app.hosting);
			tab = 'rounds';
			$('form').close();
			app.render();
			toast("You're hosting");
		} catch (err) {
			toast(err.message);
		}
	},
	hostDelete: async () => {
		const id = app.hosting, done = info(id)?.session ? 'Hosting stopped' : 'Session deleted';
		if (!(await send('hosted/delete', { id }))) return;
		forget(id);
		app.hosting = '';
		$('form').close();
		app.render();
		toast(done);
	},
};
