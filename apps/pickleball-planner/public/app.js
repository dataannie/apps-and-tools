import { $, btn, esc } from './ui.js';
import { api } from './api.js';
import { start } from './back.js';
import { app, joining, organiser } from './state.js';
import * as join from './join.js';
import * as clock from './clock.js';
import * as browse from './browse.js';
import * as sessions from './sessions.js';
import * as addPlayer from './add-player.js';
import * as cancel from './cancel.js';
import * as votes from './votes.js';
import * as share from './share.js';
import { follow, openTab } from './links.js';
import * as sessionForm from './session-form.js';
import * as places from './places.js';
import * as venues from './venues.js';
import * as group from './group.js';
import * as groups from './groups.js';
import * as host from './host.js';
import * as hostRounds from './host-rounds.js';
import * as hostSetup from './host-setup.js';
import * as hostRank from './host-rank.js';
import * as hostScore from './host-score.js';
import * as myScore from './my-score.js';
import * as hostFull from './host-full.js';
import * as stats from './stats.js';
import * as myStats from './my-stats.js';
import * as statsTable from './stats-table.js';
import * as timer from './host-timer.js';
import { openSaved } from './host-store.js';
import { watchHolds } from './hold.js';

const ICONS = {
	sessions: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
	stats: '<path d="M5 20v-7M12 20V4M19 20v-11"/>',
	venues: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16M3 12h18"/>',
	group: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
};
/* Players have the first two */
const TABS = [['sessions', 'Sessions'], ['stats', 'Stats'], ['venues', 'Venues'], ['group', 'Group']];
const SCREENS = {
	sessions: () => sessions.openPage() || browse.browseScreen(),
	stats: stats.statsScreen,
	venues: venues.venuesScreen,
	group: group.groupScreen,
};

function title(at) {
	if (!at) return TABS.find(t => t[0] === app.tab)[1];
	return at === 'groups' ? 'Groups admin' : !app.S.me && !app.S.admin ? 'Join' : at === 'code' ? 'Use another code' : 'Switch player';
}

/* On a wide screen the tabs are down the side, as icons only until the pane is opened */
const paneOpen = () => localStorage.getItem('pane') === 'open';
function showPane() {
	document.body.classList.toggle('pane-open', paneOpen());
	$('pane').setAttribute('aria-expanded', paneOpen());
}
function togglePane() {
	localStorage.setItem('pane', paneOpen() ? 'closed' : 'open');
	showPane();
}

app.render = () => {
	// The super admin only has Groups admin, so nothing stays open from a group used before
	if (app.S.admin) Object.assign(app, { tab: 'sessions', open: '', hosting: '', full: false });
	const { S } = app, at = joining(), full = !at && app.full && !!app.hosting, menu = !at && !full;
	// The other tabs need their own data, which switching player clears
	if (app.tab !== 'sessions' && !S[app.tab]) app.tab = 'sessions';
	if (at || app.tab !== 'group') group.hideCodes();
	if (at !== 'groups') groups.hideCodes();
	const courts = !at && app.hosting, fromSession = !at && app.tab === 'stats' && app.open, page = courts || fromSession || (!at && app.tab === 'sessions' && [...S.sessions, ...S.votes].some(s => s.id === app.open));
	$('back').hidden = !page;
	$('back').innerHTML = `&lsaquo; ${(courts || fromSession) && app.open ? 'Session' : 'Sessions'}`;
	$('title').hidden = page;
	$('test').hidden = !S.test;
	$('title').textContent = title(at);
	$('who').hidden = !!at && at !== 'groups';
	$('who').textContent = S.admin ? `${S.name} (super admin)` : S.me ? S.me.name + (organiser() ? ' (organiser)' : '') : '';
	$('nav').hidden = !menu;
	document.body.classList.toggle('menu', menu);
	$('nav').innerHTML = `<button data-a="pane" id="pane" aria-label="Side menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>` + TABS.slice(0, organiser() ? TABS.length : 2).map(([id, name]) => `<button data-a="tab" data-i="${id}" ${app.tab === id ? 'class="on" aria-current="page"' : ''}>
		<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span>${name}</span></button>`).join('');
	showPane();
	document.body.classList.toggle('full', full);
	$('app').innerHTML = at === 'groups' ? groups.groupsScreen() : at ? join.joinScreen() : full ? hostFull.fullScreen() : courts ? host.hostScreen() : SCREENS[app.tab]();
	if (full) hostFull.fit();
	timer.tick();
};

const ACTIONS = {
	...join.actions,
	...clock.actions,
	...browse.actions,
	...sessions.actions,
	...votes.actions,
	...addPlayer.actions,
	...cancel.actions,
	...share.actions,
	...sessionForm.actions,
	...places.actions,
	...venues.actions,
	...group.actions,
	...groups.actions,
	...host.actions,
	...hostRounds.actions,
	...hostSetup.actions,
	...hostRank.actions,
	...hostScore.actions,
	...myScore.actions,
	...hostFull.actions,
	...timer.actions,
	...stats.actions,
	...myStats.actions,
	...statsTable.actions,
	load,
	tab: openTab,
	pane: togglePane,
};
const FORMS = { ...join.forms, ...sessions.forms, ...sessionForm.forms, ...votes.forms, ...addPlayer.forms, ...cancel.forms, ...share.forms, ...venues.forms, ...group.forms, ...groups.forms, ...host.forms, ...hostSetup.forms, ...hostRounds.forms, ...hostScore.forms, ...myScore.forms, ...timer.forms };

document.addEventListener('click', e => {
	const b = e.target.closest('[data-a]');
	if (b) ACTIONS[b.dataset.a](b.dataset.i);
});
watchHolds({ ...group.holds, ...groups.holds });
document.addEventListener('submit', e => {
	e.preventDefault();
	FORMS[e.target.dataset.f]();
});

async function load() {
	try {
		app.S = await api('me');
		app.render();
		await follow();
		start();
	} catch (err) {
		// Without reception, the hosting phone carries on from its own copy
		if (!err.status && openSaved()) {
			app.render();
			return start();
		}
		$('title').textContent = 'Sessions';
		$('app').innerHTML = `<div class="card"><h2>Can't load the app</h2><p>${esc(err.message)}</p>${btn('load', 'Try again')}</div>`;
	}
}
load();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
