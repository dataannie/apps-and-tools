import { api } from './api.js';
import { token, setToken } from './store.js';
import { money, symbol, digits, toMinor, toMajor, CURRENCIES } from './money.js';
import { press, evaluate } from './calc.js';
import { splitEven } from './even.js';
import { CATEGORIES } from './categories.js';
import { paidBy } from './timeline.js';

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = {
	back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
	cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
	groups: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/>',
	people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 010 5.6M18 14c1.8.6 3 2.2 3 5"/>',
	pie: '<path d="M12 3v9h9"/><path d="M20.5 15A9 9 0 119 3.5"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
	swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
	check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back2: '<path d="M21 12H3M9 6l-6 6 6 6"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>', del: '<path d="M21 6H9l-6 6 6 6h12z"/><path d="M13 10l4 4M17 10l-4 4"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const EMO = { Food: '🍜', Transport: '🚆', Stay: '🛏️', Activities: '🎟️', Shopping: '🛍️', Other: '✨' };
const DEFAULT_EMOJI = '💸';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dayLabel = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const act = (a, html, cls = '', i = '', label = '') => `<button type="button" class="${cls}" data-a="${a}"${i !== '' ? ` data-i="${esc(i)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${html}</button>`;

const dlg = $('#sheet');
let toastTimer;
const toast = text => {
	if (dlg.open) {
		let e = dlg.querySelector('.err');
		if (!e) { e = document.createElement('p'); e.className = 'err'; e.setAttribute('role', 'alert'); dlg.append(e); }
		e.textContent = text;
		return;
	}
	const t = $('#toast');
	t.textContent = text;
	t.classList.add('on');
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
};


dlg.addEventListener('close', () => { pad = null; });
dlg.addEventListener('click', e => {
	const r = dlg.getBoundingClientRect();
	if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
});
const sheet = html => {
	if (html === undefined) return dlg.open && dlg.close();
	dlg.innerHTML = html;
	if (!dlg.open) dlg.showModal();
};

/* ---------- theme: follows the phone unless set ---------- */
const THEMEKEY = 'share-expenses-theme';
const themeNow = () => { try { return localStorage.getItem(THEMEKEY) || 'system'; } catch { return 'system'; } };
const setTheme = t => {
	try { t === 'system' ? localStorage.removeItem(THEMEKEY) : localStorage.setItem(THEMEKEY, t); } catch {}
	t === 'system' ? delete document.documentElement.dataset.theme : (document.documentElement.dataset.theme = t);
};
const themePicker = () => `<div class="stack"><h3>Theme</h3><div class="seg" role="radiogroup" aria-label="Theme">${['system', 'light', 'dark'].map(t => `<button type="button" role="radio" aria-checked="${themeNow() === t}" data-a="theme" data-i="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>`;


/* ---------- state ---------- */
let PEOPLE = null, pq = '', invite = '', ME = null, S = null, f = null, entry = '', entryHome = '', pad = null, fresh1 = false;
const gid = () => location.hash.split('/')[1];
const go = path => { if (location.hash.slice(1) === path) show(); else location.hash = path; };
const nameOf = id => S.members.find(m => m.id === id)?.name ?? 'Someone';
const who = (id, cap = true) => (id === S.me.id ? (cap ? 'You' : 'you') : nameOf(id));
const home = () => S.group.currency;
const net = id => Object.entries(S.balances).map(([c, by]) => [c, by[id] ?? 0]).filter(([, n]) => n);
const involved = p => S.me.organiser || S.me.id === p.from || S.me.id === p.to;

/* ---------- screens ---------- */
const head = (left, title, right = '') => `<header class="hd">${left}<h2>${esc(title)}</h2><div class="right">${right}</div></header>`;
const profileBtn = () => act('profile', icon('cog'), 'ib', '', 'Settings');
const cog = () => profileBtn();
const backTo = (href, name = 'back') => `<a class="ib" href="${href}" aria-label="${name === 'close' ? 'Close' : 'Back'}">${icon(name)}</a>`;

const STATUS = { active: 'Active', ready: 'Ready to settle', settled: 'Settled', archived: 'Archived', deleted: 'Deleted' };
const adminBar = tab => (ME?.admin ? `<nav class="bar two" aria-label="Admin"><a href="#"${tab === 'groups' ? ' aria-current="page"' : ''}>${icon('groups')}Groups</a><a href="#people"${tab === 'people' ? ' aria-current="page"' : ''}>${icon('people')}People</a></nav>` : '');
let homeFilter = 'all', homeQuery = '', homeStates = [], homeLoaded = false, DEMO = false;
const pill = st => `<span class="status st-${st}">${STATUS[st]}</span>`;
let homeTailOpen = false;
const row = st => `<a class="row-card" href="#g/${esc(st.group.id)}"><span class="tile">${esc(st.group.emoji || '💸')}</span><b>${esc(st.group.name)}</b>${pill(st.status)}</a>`;
const isTail = st => st.status === 'archived' || st.status === 'deleted';
function homeList() {
	const q = homeQuery.trim().toLowerCase();
	// The server sends the groups newest activity first, and the order stays through search and the filter
	const list = homeStates.filter(st => (homeFilter === 'all' || st.status === homeFilter) && st.group.name.toLowerCase().includes(q));
	if (!homeStates.length) return `<p class="dim">No groups yet.</p>${DEMO ? act('demo', 'Try with sample groups', 'primary wide') : ''}`;
	if (!list.length) return '<p class="dim">No groups match.</p>';
	// Archived and deleted groups sit in a closed section. It opens by itself when a search matches one, or when nothing else is left.
	const main = homeFilter === 'all' ? list.filter(st => !isTail(st)) : list, tail = homeFilter === 'all' ? list.filter(isTail) : [];
	const title = homeStates.some(st => st.status === 'deleted') ? 'Archived and deleted' : 'Archived';
	const forced = !!q || !main.length, open = homeTailOpen || forced;
	return main.map(row).join('') + (tail.length ? `<details class="sec" id="htail"${forced ? ' data-forced' : ''}${open ? ' open' : ''}><summary><span>${title}<span class="n">${tail.length}</span></span>${CHEVRON}</summary><div class="stack">${tail.map(row).join('')}</div></details>` : '');
}
function homeScreen() {
	// The Deleted option only shows while a group is deleted, so the filter can't stay on it
	if (homeFilter === 'deleted' && !homeStates.some(x => x.status === 'deleted')) homeFilter = 'all';
	const opts = ['all', ...Object.keys(STATUS).filter(k => k !== 'deleted' || homeStates.some(x => x.status === 'deleted'))].map(k => `<option value="${k}"${homeFilter === k ? ' selected' : ''}>${k === 'all' ? 'All' : k === 'ready' ? 'Ready' : STATUS[k]}</option>`).join('');
	return `<main class="screen"><header class="hd home"><h1>Share expenses</h1><div class="right">${cog()}</div></header>
		<a class="primary wide" href="#new">New group</a>
		${homeStates.length ? `<div class="tools"><input type="search" class="search" data-on="hsearch" placeholder="Search groups" aria-label="Search groups" autocomplete="off" enterkeyhint="search" value="${esc(homeQuery)}"><select data-on="hfilter" aria-label="Show">${opts}</select></div>` : ''}
		<div class="stack" id="hlist">${homeList()}</div></main>${adminBar('groups')}`;
}

const currencyChips = main => CURRENCIES.filter(c => c !== main).map(c => `<label class="chip"><input type="checkbox" name="others" value="${c}"><span>${c}</span></label>`).join('');
const createScreen = () => (lastEmoji = DEFAULT_EMOJI, `<main class="screen">${head(backTo('#'), 'New group')}
	<form data-form="create" class="stack">
		<div class="namerow"><label class="iconfield"><span class="lbl">Icon</span><input class="emoji" name="emoji" data-on="emoji" value="${esc(lastEmoji)}" autocomplete="off" inputmode="text" spellcheck="false" aria-label="Icon, any emoji"></label>
		<label class="grow">Group name<input name="name" maxlength="24" required autocomplete="off" placeholder="Japan trip" enterkeyhint="next"></label></div>
		<label>Main currency<select name="currency" data-on="main">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label>
		<details class="more"><summary>Other currencies</summary><div class="chips" id="others">${currencyChips('AUD')}</div></details>
		<button class="primary wide" type="submit">Create group</button></form></main>`);

/* Before anyone is signed in: the app code, then who they are */
const codeScreen = () => `<main class="screen"><header class="hd home"><h1>Share expenses</h1></header>
	<form data-form="code" class="stack">
		<input class="sr" type="text" name="username" id="username" value="app" autocomplete="username" tabindex="-1" aria-hidden="true">
		<div class="field"><label class="lbl" for="code">App code</label><div class="codebox"><input type="password" name="code" id="code" autocomplete="current-password" autocapitalize="off" spellcheck="false" required enterkeyhint="go"><button type="button" class="show" data-a="showcode" aria-label="Show code"><span>Show</span></button></div></div>
		<button class="primary wide" type="submit">Continue</button></form></main>`;
const CHEVRON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
/* Names that start with what is typed, then Add if no name matches exactly. Capitals and extra spaces don't count. */
const nameList = typed => {
	const raw = typed.trim().replace(/\s+/g, ' '), q = raw.toLowerCase();
	const add = raw && !ME.people.some(x => x.name.toLowerCase() === q) ? raw : '';
	const row = (a, html, i) => act(a, html, '', i).replace('<button ', '<button role="option" ');
	return ME.people.filter(x => x.name.toLowerCase().startsWith(q)).map(x => row('pick', esc(x.name), x.id)).join('') + (add ? row('addname', `Add “${esc(add)}”`, add) : '');
};
const whoScreen = () => `<main class="screen"><header class="hd home"><h1>Who are you?</h1></header>
	<form data-form="newname" class="stack"><div class="field"><label class="lbl" for="name">Name</label><div class="combo"><input id="name" name="name" data-on="who" role="combobox" aria-expanded="false" aria-controls="names" aria-autocomplete="list" maxlength="24" placeholder="Search" autocomplete="off" enterkeyhint="go"><button type="button" class="chevbtn" data-a="togglenames" aria-label="Show names" tabindex="-1">${CHEVRON}</button><div class="names" id="names" role="listbox" aria-label="Names" hidden></div></div></div></form>
	${act('othercode', 'Use another code', 'linkbtn')}</main>`;
/* The list is closed until the box is tapped. It closes on a pick, a tap outside or Escape. */
const namesOpen = () => !$('#names').hidden;
const openNames = () => { const box = $('#name'); $('#names').innerHTML = nameList(box.value); $('#names').hidden = false; box.setAttribute('aria-expanded', 'true'); };
const closeNames = () => { const list = $('#names'); if (!list) return; list.hidden = true; $('#name').setAttribute('aria-expanded', 'false'); };
document.addEventListener('focusin', e => { if (e.target.id === 'name') openNames(); });
document.addEventListener('click', e => {
	if (e.target.id === 'name' && !namesOpen()) openNames();
	else if ($('#names') && e.target.isConnected && !e.target.closest('.combo')) closeNames();
});
document.addEventListener('keydown', e => {
	if (!e.target.closest?.('.combo')) return;
	if (e.key === 'ArrowDown' && !namesOpen()) openNames();
	const rows = [...$('#names').querySelectorAll('button')], at = rows.indexOf(e.target);
	if (e.key === 'ArrowDown') rows[Math.min(at + 1, rows.length - 1)]?.focus();
	else if (e.key === 'ArrowUp' && at >= 0) (rows[at - 1] ?? $('#name')).focus();
	else if (e.key === 'Escape' && namesOpen()) { closeNames(); $('#name').focus(); }
	else return;
	e.preventDefault();
});

/* The group: Balances and Timeline, with the bottom bar */
function bar(tab) {
	const g = gid();
	return `<nav class="bar" aria-label="Group"><a href="#g/${g}"${tab === 'balances' ? ' aria-current="page"' : ''}>Balances</a>
		${ro() ? '<span></span>' : `<a class="add" href="#g/${g}/add/1" aria-label="Add expense">${icon('plus')}</a>`}
		<a href="#g/${g}/timeline"${tab === 'timeline' ? ' aria-current="page"' : ''}>Timeline</a></nav>`;
}
/* ---------- People, for an admin ---------- */
const inGroups = p => p.groups.filter(g => !g.gone);
const counts = p => {
	const gs = inGroups(p), o = gs.filter(g => g.organiser).length;
	return gs.length ? [o ? `Organiser of ${o}` : '', `Member of ${gs.length}`].filter(Boolean).join(' · ') : p.groups.length ? 'Only in a deleted group' : 'Not in a group';
};
const prow = (p, a) => `<button type="button" class="person prow" data-a="${a}" data-i="${esc(p.id)}"><b>${esc(p.name)}</b><span class="grow dim small">${counts(p)}</span></button>`;
const peopleList = () => {
	const q = pq.trim().toLowerCase(), list = PEOPLE.people.filter(p => p.name.toLowerCase().includes(q));
	return list.length ? `<div class="card">${list.map(p => prow(p, 'person')).join('')}</div>` : '<p class="dim">No one matches.</p>';
};
const peopleScreen = () => `<main class="screen"><header class="hd home"><h1>People</h1><div class="right">${cog()}</div></header>
	<input type="search" data-on="psearch" placeholder="Search people" aria-label="Search people" autocomplete="off" enterkeyhint="search" value="${esc(pq)}">
	<div id="plist">${peopleList()}</div>
	${PEOPLE.deleted.length ? `<details class="sec"><summary><span>Deleted<span class="n">${PEOPLE.deleted.length}</span></span>${CHEVRON}</summary><div class="card">${PEOPLE.deleted.map(p => prow(p, 'person')).join('')}</div></details>` : ''}</main>${adminBar('people')}`;
const repaintPeople = () => { if (route()[0] === 'people') $('#app').innerHTML = peopleScreen(); };
const personOf = id => [...PEOPLE.people, ...PEOPLE.deleted].find(x => x.id === id);
function personSheet(p) {
	if (p.deleted) return sheet(`<h3>${esc(p.name)}</h3><p class="dim small">Deleted. Their expenses and balances are kept.</p>${act('restoreperson', 'Restore', 'primary wide', p.id)}${p.groups.length ? '' : act('ask-delperson', 'Delete for good', 'danger wide', p.id)}`);
	const gs = inGroups(p);
	sheet(`<h3>${esc(p.name)}</h3><p class="dim small">${counts(p)}</p>
		${gs.length ? `<h3>Organiser of</h3><div class="card">${gs.map(g => `<div class="person slim"><b class="grow">${esc(g.name)}</b>${act('porg', g.organiser ? `${icon('check')}On` : 'Off', `chip tog${g.organiser ? ' on' : ''}`, `${p.id}|${g.id}`, `${g.name}: organiser ${g.organiser ? 'on' : 'off'}`)}</div>`).join('')}</div>` : ''}
		${act('ask-delperson', 'Delete user', 'danger wide', p.id)}`);
}
const ro = () => S.status === 'archived' || S.status === 'deleted';

const first = list => list.map(m => (m.id === S.me.id ? 'you' : m.name)).join(', ');
function statusCard() {
	const waiting = S.members.filter(m => !S.done.includes(m.id)), iDone = S.done.includes(S.me.id);
	let detail = '', button = '';
	if (S.status === 'deleted') button = '';
	else if (S.status === 'archived') { button = S.me.organiser ? act('archive', 'Unarchive', 'ghost sm') : ''; }
	else if (!S.expenses.length) detail = '';
	else if (S.status === 'active') { detail = `Waiting on ${first(waiting)}.`; button = iDone ? act('done', 'Undo', 'ghost sm') : act('done', 'I&rsquo;m done adding', 'primary sm'); }
	else { button = act('done', 'Undo', 'ghost sm'); }
	return `<div class="card status-card"><div class="srow"><div class="sinfo"><b class="sword st-${S.status}">${STATUS[S.status]}</b>${detail ? `<span class="dim small">${detail}</span>` : ''}</div>${button}</div></div>`;
}

const mineLine = () => {
	const parts = net(S.me.id);
	if (!parts.length) return '<span class="dim">You&rsquo;re even</span>';
	return parts.map(([c, n]) => `<span class="${n > 0 ? 'pos' : 'neg'}">${n > 0 ? 'You&rsquo;re owed' : 'You owe'} <b>${money(Math.abs(n), c)}</b></span>`).join('');
};
const groupHead = (tab) => `<header class="hd">${backTo('#')}<button type="button" class="title" data-a="info" aria-label="${esc(S.group.name)}, members and details">${esc(S.group.name)} &rsaquo;</button><div class="right">${cog()}</div></header>
`;

const summary = () => {
	const parts = net(S.me.id);
	const rows = parts.length ? parts.map(([c, n]) => `<div class="sum-row"><span>${n > 0 ? 'You&rsquo;re owed' : 'You owe'}</span><b class="${n > 0 ? 'pos' : 'neg'}">${money(Math.abs(n), c)}</b></div>`).join('') : '<div class="sum-row"><span>You&rsquo;re even</span></div>';
	return `<details class="sec" open><summary><span>Summary</span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="card">${rows}</div></details>`;
};
function balancesTab() {
	const row = (p, i, mine) => `<div class="pay"><div class="route"><span><b>${esc(who(p.from))}</b> pay${p.from === S.me.id ? '' : 's'} <b>${esc(who(p.to, false))}</b></span><strong class="due${mine && p.from === S.me.id ? ' neg' : mine ? ' pos' : ''}">${mine ? (p.from === S.me.id ? '−' : '+') : ''}${money(p.amount, p.currency)}</strong></div>${involved(p) && !ro() ? act('paid', 'Paid', 'ghost sm', i) : ''}</div>`;
	const all = S.payments.map((p, i) => ({ p, i, mine: p.from === S.me.id || p.to === S.me.id }));
	const mine = all.filter(x => x.mine), others = all.filter(x => !x.mine);
	const list = (items, title) => (items.length ? `<details class="sec" open><summary><span>${title}<span class="n">${items.length}</span></span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="card">${items.map(x => row(x.p, x.i, x.mine)).join('')}</div></details>` : '');
	const done = activities();
	if (!S.expenses.length) return `<section class="stack-lg">${ro() ? statusCard() : ''}<p class="empty">No expenses yet.</p></section>`;
	if (!all.length) return `<section class="stack-lg">${statusCard()}${orgBtns()}${done}</section>`;
	return `<section class="stack-lg">${statusCard()}${orgBtns()}${summary()}${list(mine, 'Your payments')}${list(others, mine.length ? 'Others' : 'Payments')}${done}</section>`;
}

/* What has happened since the group started settling: payments marked paid and conversions, newest first */
function activities() {
	const org = S.me.organiser && !ro(), last = S.conversions.at(-1);
	const row = (tile, text, sub, end, note = '') => `<div class="pay"><span class="tile ok">${tile}</span><div class="route"><span>${text}</span>${sub ? `<small>${sub}</small>` : ''}${note ? `<small>${note}</small>` : ''}</div>${end}</div>`;
	const items = [
		...S.settled.map(p => ({ at: p.at, html: row(icon('check'), `<b>${esc(who(p.from))}</b> paid <b>${esc(who(p.to, false))}</b>`, money(p.amount, p.currency),
			!p.locked && (S.me.organiser || p.from === S.me.id || p.to === S.me.id) && !ro() ? act('undo', 'Undo', 'ghost sm', p.id) : '', p.locked ? 'Undo the conversion first' : '') })),
		...S.conversions.map(c => ({ at: c.at, html: row(icon('swap'), `<b>Converted to ${esc(c.currency)}</b>`, `${esc(Object.keys(c.rates).join(', '))} · ${esc(who(c.createdBy))}`,
			org && c.undo ? act('undoconv', 'Undo', 'ghost sm', c.id) : '', org && c === last && !c.undo ? 'Undo later payments first' : '') })),
	].sort((x, y) => y.at - x.at);
	return items.length ? `<details class="sec" open><summary><span>Activities<span class="n">${items.length}</span></span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="card">${items.map(x => x.html).join('')}</div></details>` : '';
}

/* ---------- convert all ---------- */
const owingIn = () => Object.entries(S.balances).filter(([, by]) => Object.values(by).some(n => n)).map(([c]) => c);
const convertible = () => { const c = owingIn(); return c.length > 1 || (c.length === 1 && c[0] !== home()); };
const markAllBtn = () => (S.me.organiser && S.status === 'active' && S.expenses.length && S.members.some(m => !S.done.includes(m.id)) ? act('doneall', 'Mark all as done adding', 'ghost wide') : '');
const convertBtn = () => (S.me.organiser && !ro() && convertible() ? act('convert', `Convert all to ${esc(home())}`, 'ghost wide') : '');
/* The two organiser buttons sit together under the status card */
const orgBtns = () => { const b = markAllBtn() + convertBtn(); return b ? `<div class="btn-pair">${b}</div>` : ''; };
let cv = null;
const cvSources = () => owingIn().filter(c => c !== cv.to);
const cvReady = () => cvSources().length > 0 && cvSources().every(c => cv.rates[c]?.value > 0);
async function cvLoad() {
	const mine = cv, to = cv.to;
	await Promise.all(cvSources().map(async c => {
		if (mine.rates[c]) return;
		try { const r = await api(`g/${gid()}/rate?from=${c}&to=${to}`); mine.rates[c] = { value: r.rate, date: r.date }; } catch { mine.rates[c] = { value: null }; }
	}));
	if (cv === mine && mine.to === to) cvPaint();
}
function cvPaint() {
	const list = cvSources();
	const rows = list.map(c => {
		const r = cv.rates[c];
		if (!r) return `<div class="sum-row"><span>${esc(c)}</span><span class="dim">Getting rate</span></div>`;
		if (r.edit || !(r.value > 0)) return `<label class="sum-row">1 ${esc(c)} =<span class="rate"><input data-on="rate" data-c="${esc(c)}" inputmode="decimal" autocomplete="off" aria-label="${esc(c)} to ${esc(cv.to)} rate" value="${r.value > 0 ? Number(r.value.toPrecision(6)) : ''}"> ${esc(cv.to)}</span></label>`;
		return `<div class="sum-row"><span>1 ${esc(c)} = ${Number(r.value.toPrecision(4))} ${esc(cv.to)}${r.date && !r.typed ? `<br><small class="dim">Rate from ${dayLabel(r.date)}</small>` : ''}</span>${act('editrate', 'Edit', 'ghost sm', c, `Edit ${c} rate`)}</div>`;
	}).join('');
	sheet(`<form data-form="convertall" class="stack"><h3>Convert all to</h3>
		<select name="to" data-on="convto" aria-label="Currency">${S.group.currencies.map(c => `<option value="${c}"${c === cv.to ? ' selected' : ''}>${c}${c === home() ? ' (main)' : ''}</option>`).join('')}</select>
		${list.length ? `<div class="card">${rows}</div>` : '<p class="dim">Nothing to convert.</p>'}
		<div class="duo foot"><button class="primary" type="submit" id="cvgo"${cvReady() ? '' : ' disabled'}>Convert</button>${act('close', 'Cancel', 'ghost')}</div></form>`);
}

let payerFilter = { group: '', id: '' };
const payerNow = () => (payerFilter.group === gid() && S.members.some(m => m.id === payerFilter.id) ? payerFilter.id : '');
function timelineTab() {
	const pid = payerNow();
	if (!S.expenses.length && !S.settled.length) return '<section><p class="empty">No expenses yet.</p></section>';
	const items = [
		...paidBy(S.expenses, pid).map(e => ({ day: e.date, at: e.at ?? 0, e })),
		...(pid ? [] : S.settled.map(p => ({ day: new Date(p.at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), at: p.at, p }))),
	].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.at - a.at));
	const days = [];
	for (const it of items) (days.at(-1)?.day === it.day ? days.at(-1) : days[days.push({ day: it.day, list: [] }) - 1]).list.push(it);
	const entry = it => {
		if (it.e) {
			const e = it.e, conv = e.currency !== e.bucket;
			return act('open', `<span class="tile">${EMO[e.category] ?? '✨'}</span><span class="grow"><b>${esc(e.title)}</b><small>${esc(who(e.paidBy))} paid</small></span><span class="end"><b>${money(e.amount, e.currency)}</b>${conv ? `<small>${money(e.bucketAmount, e.bucket)}</small>` : ''}</span>`, 'item', e.id);
		}
		const p = it.p;
		return `<div class="item pdone"><span class="tile ok">${icon('check')}</span><span class="grow"><b>${esc(who(p.from))} paid ${esc(who(p.to, false))}</b></span><span class="end"><b>${money(p.amount, p.currency)}</b></span></div>`;
	};
	const opts = [`<option value=""${pid ? '' : ' selected'}>Paid by: Everyone</option>`, ...S.members.map(m => `<option value="${esc(m.id)}"${m.id === pid ? ' selected' : ''}>Paid by: ${esc(m.id === S.me.id ? 'You' : m.name)}</option>`)].join('');
	const bar = `<div class="tl-bar"><select name="paidby" data-on="paidby" aria-label="Paid by">${opts}</select>${act('alldays', 'Collapse all', 'ghost sm')}</div>`;
	const body = days.length ? days.map(d => `<details class="sec day-sec" open><summary><span>${dayLabel(d.day)}<span class="n">${d.list.length}</span></span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>${d.list.map(entry).join('')}</details>`).join('') : `<p class="empty">No expenses paid by ${esc(nameOf(pid))}.</p>`;
	return `<section class="stack-lg" id="timeline">${bar}${body}</section>`;
}

const notInScreen = () => `<main class="screen">${head(backTo('#'), 'Group')}<p><b>You&rsquo;re not in this group.</b></p><p class="dim">Ask an organiser to add you.</p></main>`;
function infoScreen() {
	const org = S.me.organiser && !ro(), g = S.group, gone = S.status === 'deleted';
	const end = gone ? act('restoregroup', 'Restore group', 'ghost wide mt')
		: `${S.me.organiser ? act('archive', ro() ? 'Unarchive group' : 'Archive group', 'ghost wide mt') : ''}${S.me.organiser && ro() ? act('ask-delgroup', 'Delete group', 'danger wide') : ''}${act('leave', 'Leave group', 'danger wide')}`;
	return `<main class="screen">${head(backTo(`#g/${g.id}`), 'Group', cog())}
		${org ? act('editgroup', `<span class="tile">${esc(g.emoji || '💸')}</span><b>${esc(g.name)}</b>${icon('more')}`, 'row-card', '', 'Rename group or change icon') : ''}
		<h3>Members</h3>
		${org ? `<form data-form="addmember" class="inline-form"><input name="name" aria-label="Add a member" enterkeyhint="done" maxlength="24" placeholder="Add a member" required autocomplete="off"><button class="primary" type="submit">Add</button></form>` : ''}
		<div class="card">${S.members.map(m => `<div class="person slim"><b class="grow">${esc(m.id === S.me.id ? `${m.name} (you)` : m.name)}</b>${m.organiser ? '<span class="tag">Organiser</span>' : ''}${(org || m.id === S.me.id) && !ro() ? act('member', icon('more'), 'ib', m.id, 'Member options') : ''}</div>`).join('')}</div>
		<h3>Currencies</h3>${org ? act('currencies', 'Change currencies', 'ghost sm') : ''}<div class="chips">${g.currencies.map(c => `<span class="chip fixed on"><span>${c}${c === g.currency ? ' · main' : ''}</span></span>`).join('')}</div>
		${end}</main>`;
}


/* ---------- add / edit expense (three steps, same header and heading position each time) ---------- */
const foreign = () => f.currency !== home();
const converting = () => foreign() && f.convert;
const avail = () => [...new Set([...S.group.currencies, f.currency])];
const amt = () => toMinor(Number(f.amount || 0), f.currency);
const bcur = () => (converting() ? home() : f.currency);
const total = () => (converting() ? toMinor(Number(f.home || 0), home()) : amt());
const fresh = () => ({ key: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, amount: '', currency: S.group.currency, convert: false, home: '', homeEdited: false, active: 'orig', rate: null, title: '', category: 'Food', date: today(), paidBy: S.me.id, picked: new Set(S.members.map(m => m.id)), fixed: {} });
function fromExpense(e) {
	const ids = e.shares.map(s => s.member), ev = splitEven(e.bucketAmount, ids);
	const even = ev.every(x => e.shares.find(y => y.member === x.member)?.amount === x.amount), conv = e.currency !== e.bucket;
	return {
		id: e.id, amount: String(toMajor(e.amount, e.currency)), currency: e.currency, convert: conv, home: conv ? String(toMajor(e.bucketAmount, home())) : '', homeEdited: conv, active: 'orig', rate: e.rate,
		title: e.title, category: e.category, date: e.date, paidBy: e.paidBy, picked: new Set(ids),
		fixed: even ? {} : Object.fromEntries(e.shares.map(x => [x.member, String(toMajor(x.amount, e.bucket))])),
	};
}
const suggest = () => {
	if (!converting() || f.homeEdited || !f.rate) return;
	f.home = f.amount ? String(toMajor(toMinor(Number(f.amount) * f.rate, home()), home())) : '';
};
async function getRate() {
	const mine = f, from = f.currency;
	f.rate = undefined;
	try {
		const r = await api(`g/${gid()}/rate?from=${from}&to=${home()}`);
		if (f === mine && f.currency === from) f.rate = r.rate;
	} catch {
		if (f === mine && f.currency === from) { f.rate = null; if (f.convert) { f.active = 'home'; entryHome = ''; fresh1 = false; } }
	}
	if (f !== mine || f.currency !== from) return;
	suggest();
	paint1();
}

const steps = n => `<div class="steps" aria-hidden="true">${[1, 2, 3].map(i => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</div>`;
const stepHead = (n, title, action) => `${head(n === 1 ? backTo(`#g/${gid()}`, 'close') : backTo(`#g/${gid()}/add/${n - 1}`), f.id ? 'Edit expense' : '', action)}${steps(n)}<h1 class="q">${title}</h1>`;

const symText = (cur, text) => symbol(cur) + (symbol(cur).length > 1 ? ' ' : '') + (text || '0').replace('-', '−');
const settleOf = e => evaluate(e.replace(/[+\-−×÷]$/, ''));
const activeHome = () => converting() && f.active === 'home';
/* Typing: the first digit replaces a number that was filled in for you */
const typeInto = (text, k, places, fresh) => (fresh && /[\d.]/.test(k) ? press('', k, places) : press(text, k, places));

const KEYS = ['7', '8', '9', '÷', '×', '4', '5', '6', '−', '+', '1', '2', '3', 'back', '.', '0'];
const keysHtml = (a, goA, goLabel, goId) => `<div class="keys">${KEYS.map(k => `<button type="button" data-a="${a}" data-i="${k}" class="${'+−×÷'.includes(k) ? 'op' : ''}${k === 'back' ? ' k-back' : ''}${k === '0' ? ' k-zero' : ''}"${k === 'back' ? ' aria-label="Delete"' : ''}>${k === 'back' ? icon('del') : k}</button>`).join('')}<button type="button" class="go" data-a="${goA}" aria-label="${goLabel}" id="${goId}">${icon('arrow')}</button></div>`;

const convRow = () => {
	if (!foreign()) return '';
	const sw = `<label class="switch"><input type="checkbox" data-on="convert"${f.convert ? ' checked' : ''}><i></i><span>Convert to ${home()}</span></label>`;
	if (!f.convert) return `<div class="conv">${sw}</div>`;
	if (f.rate === undefined) return `<div class="conv">${sw}</div>`;
	const a = Number(f.amount), h = Number(f.home), eff = f.homeEdited && a > 0 && h > 0 ? h / a : f.rate;
	return `<div class="conv">${sw}${f.homeEdited && f.rate ? act('userate', 'Use rate', 'ghost sm') : ''}${eff ? `<small class="dim">1 ${f.currency} = ${Number(eff.toPrecision(4))} ${home()}${f.homeEdited ? ' (edited)' : ''}</small>` : ''}</div>`;
};
function step1() {
	return `<main class="screen flow">${stepHead(1, 'How much?', `<button type="button" class="primary sm" data-a="next1" id="n1">Next</button>`)}
		<div id="amts"></div><p class="dim preview" id="preview"></p>
		<div id="ctl"></div>
		${keysHtml('key', 'next1', 'Next', 'go')}</main>`;
}
const rowBtn = (id, label, text, on) => `<button type="button" class="amtrow${on ? ' on' : ''}" data-a="focus" data-i="${id}" aria-pressed="${on}"><span class="al">${label}</span><span class="av">${text}</span></button>`;
function paint1() {
	if (!$('#amts')) return;
	const cur = f.currency, hc = home(), v = evaluate(entry);
	f.amount = v ? String(toMajor(toMinor(v, cur), cur)) : '';
	if (activeHome()) { const hv = evaluate(entryHome); f.home = hv ? String(toMajor(toMinor(hv, hc), hc)) : ''; }
	else suggest();
	if (converting()) {
		const hText = activeHome() ? symText(hc, entryHome) : f.home ? money(toMinor(Number(f.home), hc), hc) : '—';
		$('#amts').innerHTML = rowBtn('orig', 'Spent', symText(cur, entry), !activeHome()) + rowBtn('home', 'Counts as', hText, activeHome());
	} else $('#amts').innerHTML = `<p class="amount">${esc(symText(cur, entry))}</p>`;
	const pv = activeHome() ? null : v;
	$('#preview').textContent = pv !== null && /[+\-×÷]/.test(entry) ? `= ${money(toMinor(pv, cur), cur)}` : '';
	$('#ctl').innerHTML = `${avail().length > 1 ? `<div class="chips nowrap" role="group" aria-label="Currency">${avail().map(c => `<button type="button" data-a="cur" data-i="${c}" class="chip${c === cur ? ' on' : ''}">${c}</button>`).join('')}</div>` : ''}${convRow()}`;
	const ready = settleOf(entry) > 0 && (!converting() || (activeHome() ? settleOf(entryHome) : Number(f.home)) > 0);
	$('#n1').disabled = $('#go').disabled = !ready;
}

function step2() {
	return `<main class="screen flow">${stepHead(2, 'What was it?', `<button type="button" class="primary sm" data-a="next2">Next</button>`)}
		<form data-form="next2" class="plain"><input class="what" name="title" data-on="title" maxlength="40" value="${esc(f.title)}" placeholder="Dinner" autocomplete="off" aria-label="What was it?" enterkeyhint="next"></form>
		<div class="chips" role="group" aria-label="Category">${CATEGORIES.map(c => act('cat', c, `chip${c === f.category ? ' on' : ''}`, c)).join('')}</div>
		<div class="field"><span class="lbl">Paid by</span><div class="chips">${S.members.map(m => act('payer', esc(m.id === S.me.id ? 'You' : m.name), `chip${m.id === f.paidBy ? ' on' : ''}`, m.id)).join('')}</div></div>
		${f.id ? `<label>Date<input type="date" name="date" data-on="date" value="${esc(f.date)}" max="${today()}"></label>` : ''}</main>`;
}

function shareRows() {
	const cur = bcur(), ids = S.members.filter(m => f.picked.has(m.id)).map(m => m.id);
	const fixedSum = ids.reduce((n, id) => n + (id in f.fixed ? toMinor(Number(f.fixed[id]), cur) : 0), 0);
	const free = ids.filter(id => !(id in f.fixed)), rem = total() - fixedSum;
	const ev = free.length ? splitEven(Math.max(rem, 0), free) : [];
	const rows = S.members.map(m => ({ id: m.id, on: f.picked.has(m.id), fixed: m.id in f.fixed, amount: !f.picked.has(m.id) ? 0 : m.id in f.fixed ? toMinor(Number(f.fixed[m.id]), cur) : ev.find(x => x.member === m.id)?.amount ?? 0 }));
	return { rows, cur, left: free.length ? Math.min(rem, 0) : rem };
}
function step3() {
	const { rows, cur, left } = shareRows();
	return `<main class="screen flow">${stepHead(3, 'Who shares it?', `<button type="button" class="primary sm" data-a="save">Save</button>`)}
		<div class="sumrow"><p class="sum"><b>${money(total(), cur)}</b> · ${esc(f.title || 'Expense')} · ${esc(who(f.paidBy))} paid</p>${Object.keys(f.fixed).length || f.picked.size < S.members.length ? act('reset', 'Reset', 'textbtn') : '<span class="textbtn off" aria-hidden="true">Reset</span>'}</div>
		<div class="card">${rows.map(r => `<div class="share${r.on ? ' on' : ''}">${act('tick', `<span class="box">${r.on ? icon('check') : ''}</span><b>${esc(who(r.id))}</b>`, 'who', r.id)}${r.on ? act('amount', `<span class="${r.fixed ? 'typed' : ''}">${money(r.amount, cur)}</span>`, 'amtbtn', r.id) : ''}</div>`).join('')}</div>
		<p class="${left ? 'neg' : 'dim'} small">${left ? `${money(Math.abs(left), cur)} ${left > 0 ? 'left to assign' : 'over'}` : ''}</p></main>`;
}


/* ---------- routing ---------- */
/* What the phone keeps in memory so a screen opens at once: the group and the home list it last read. A screen shows what it has,
   and checks for anything newer in the background, redrawing only if something changed. It all goes when the phone's sign-in or person changes. */
const STALE = 3000;
const fetched = new WeakMap();
let epoch = 0, homeAt = 0;
const stamp = x => (fetched.set(x, Date.now()), x);
/* How old a group is. An answer to a change counts as fresh from when it arrives, and the group's row on the home list takes its new name, icon and status.
   Changes that move a group up the list (expenses, payments, conversions) also make the home list check again. */
const age = x => {
	if (!fetched.has(x)) {
		stamp(x);
		homeStates = homeStates.map(h => (h.group.id === x.group.id ? { group: { ...h.group, name: x.group.name, emoji: x.group.emoji, status: x.status }, status: x.status } : h));
	}
	return Date.now() - fetched.get(x);
};
const fetchState = async g => stamp(await api(`g/${g}/state`));
/* Picking a name answers with the home page, so it opens without asking again */
const named = r => { forgetAll(); ME = r; homeStates = r.groups.map(g => ({ group: g, status: g.status })); homeLoaded = true; homeAt = Date.now(); show(); };
const forgetHome = () => { homeStates = []; homeLoaded = false; homeAt = 0; };
const forgetAll = () => { epoch++; PEOPLE = null; pq = ''; homeQuery = ''; homeFilter = 'all'; invite = ''; ME = null; S = null; f = null; cv = null; forgetHome(); payerFilter = { group: '', id: '' }; };
const route = () => location.hash.slice(1).split('/');
const onGroup = g => { const p = route(); return p[0] === 'g' && p[1] === g && p[2] !== 'add'; };
const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') && $('#app').contains(document.activeElement);

/* Draw a screen again without losing the scroll position or which days are open */
function repaint(html) {
	const y = scrollY, open = [...document.querySelectorAll('.day-sec')].map(d => d.open);
	$('#app').innerHTML = html();
	document.querySelectorAll('.day-sec').forEach((d, i) => { if (open[i] !== undefined) d.open = open[i]; });
	scrollTo(0, y);
	syncAllDays();
}
const groupScreen = p => (p[2] === 'info' ? infoScreen() : (tab => `<main class="screen grp">${groupHead(tab)}${tab === 'timeline' ? timelineTab() : balancesTab()}</main>${bar(tab)}`)(p[2] === 'timeline' ? 'timeline' : 'balances'));

/* Something the background check couldn't do because the sign-in or the group has gone */
function lost(err, e) {
	if (e !== epoch) return;
	if (err.status === 401) { forgetAll(); show(); } else if (err.status === 403 || err.status === 404) { S = null; show(); }
}

async function refreshGroup(g) {
	const e = epoch, was = S;
	try {
		const next = await fetchState(g);
		// Gone quiet if the person moved on, or a change of their own landed in the meantime and is newer
		if (e !== epoch || S !== was) return;
		const changed = JSON.stringify(next) !== JSON.stringify(S);
		S = next;
		if (changed && onGroup(g) && !dlg.open && !typing()) repaint(() => groupScreen(route()));
	} catch (err) { lost(err, e); }
}

async function refreshHome() {
	const e = epoch, was = homeStates;
	try {
		const next = await api('home');
		if (e !== epoch || homeStates !== was || !next.person) return;
		const changed = JSON.stringify(next.groups) !== JSON.stringify(ME.groups);
		ME = next;
		homeStates = next.groups.map(g => ({ group: g, status: g.status }));
		homeAt = Date.now();
		if (changed && !route()[0] && !dlg.open && !typing()) repaint(homeScreen);
	} catch (err) { lost(err, e); }
}

/* Who this phone is, from the server. A refused token means the phone has to enter the code again. */
async function loadMe(forHome) {
	ME = null;
	if (!token()) return;
	try {
		// The home page needs each group's status too, and gets it with who this is in one call
		ME = await api(forHome ? 'home' : 'me');
		if (forHome && ME.person) { homeStates = ME.groups.map(g => ({ group: g, status: g.status })); homeLoaded = true; homeAt = Date.now(); }
	} catch (err) { if (err.status !== 401) throw err; setToken(''); forgetAll(); }
}

async function show() {
	const p = route();
	let later;
	try {
		let html = '', after;
		const isHome = !['new', 'j', 'g', 'people'].includes(p[0]);
		// Opening the app on a group: who this is and the group load together, since the group's own answer tells a signed-out phone too
		if (!ME && p[0] === 'g' && p[1] && token() && S?.group.id !== p[1]) {
			const e = epoch, [, group] = await Promise.all([loadMe(false), fetchState(p[1])]);
			if (e === epoch && ME?.person) S = group;
		}
		if (!ME) await loadMe(isHome);
		if (!ME) { $('#app').innerHTML = codeScreen(); return; }
		if (!ME.person) { $('#app').innerHTML = whoScreen(); return; }
		// The invite needs the app code, which the phone only asks for once it knows who this is
		if (!invite) api('invite').then(r => { invite = r.code; }, () => {});
		if (p[0] === 'new') html = createScreen();
		// Old group links open the group for its members. Anyone else is told they are not in it.
		else if (p[0] === 'j') return location.replace(`#g/${p[1]}`);
		else if (p[0] === 'people') { if (!ME.admin) return go(''); PEOPLE = await api('people'); html = peopleScreen(); }
		else if (p[0] === 'g') {
			// A group already in memory opens at once. Past a few seconds old, it is checked in the background.
			if (S?.group.id !== p[1]) S = await fetchState(p[1]);
			else if (p[2] !== 'add' && age(S) > STALE) later = () => refreshGroup(p[1]);
			if (p[2] === 'add') {
				const n = Number(p[3]) || 1;
				if (ro()) return go(`g/${p[1]}`);
				if (!f) { f = fresh(); entry = ''; }
				if (n > 1 && !(Number(f.amount) > 0)) return go(`g/${p[1]}/add/1`);
				html = [step1, step2, step3][n - 1]();
				after = n === 1 ? () => { paint1(); if (converting() && f.rate === undefined) getRate(); } : n === 2 ? () => { if (!f.id && !f.title) document.querySelector('.what')?.focus(); } : null;
			} else {
				f = null;
				html = groupScreen(p);
			}
		} else {
			if (!homeLoaded) await loadMe(true);
			else if (Date.now() - homeAt > STALE) later = refreshHome;
			if (!ME) return show();
			await configDone;
			html = homeScreen();
		}
		$('#app').innerHTML = html;
		after?.();
		scrollTo(0, 0);
		later?.();
	} catch (err) {
		if (err.status === 401) { forgetAll(); return show(); }
		if (err.status === 403 && p[0] === 'g') { S = null; $('#app').innerHTML = notInScreen(); return; }
		toast(err.message);
	}
}

/* Coming back to the app after a while: check what's on screen */
document.addEventListener('visibilitychange', () => {
	if (document.visibilityState !== 'visible' || !ME?.person) return;
	const p = route();
	if (p[0] === 'g' && p[2] !== 'add' && S?.group.id === p[1] && age(S) > STALE) refreshGroup(p[1]);
	else if (!p[0] && homeLoaded && Date.now() - homeAt > STALE) refreshHome();
});

/* ---------- actions ---------- */
const ACTIONS = {

	key: k => {
		if (activeHome()) {
			entryHome = typeInto(entryHome, k, digits(home()), fresh1);
			fresh1 = false;
			f.homeEdited = true;
		} else entry = typeInto(entry, k, digits(f.currency), false);
		paint1();
	},
	focus: i => {
		f.active = i;
		if (i === 'home') { entryHome = f.home || ''; fresh1 = !!entryHome; }
		paint1();
	},
	userate: () => { f.homeEdited = false; f.active = 'orig'; entryHome = ''; suggest(); paint1(); },
	next1: () => {
		const v = settleOf(entry), hc = home();
		if (!(v > 0)) return;
		if (converting()) {
			const hv = activeHome() ? settleOf(entryHome) : Number(f.home);
			if (!(hv > 0)) return;
			f.home = String(toMajor(toMinor(hv, hc), hc));
		}
		entry = String(toMajor(toMinor(v, f.currency), f.currency));
		go(`g/${gid()}/add/2`);
	},
	next2: () => {
		if (!f.title.trim()) { document.querySelector('.what')?.focus(); throw new Error('Add what it was for'); }
		go(`g/${gid()}/add/3`);
	},
	cur: c => {
		f.currency = c; f.home = ''; f.homeEdited = false; f.convert = false; f.rate = null; f.active = 'orig'; entryHome = '';
		entry = entry.replace(/\d*\.\d*/g, n => (digits(c) ? n.slice(0, n.indexOf('.') + 1 + digits(c)) : n.slice(0, n.indexOf('.'))));
		paint1();
	},
	cat: c => { f.category = c; document.querySelectorAll('[data-a="cat"]').forEach(b => b.classList.toggle('on', b.dataset.i === c)); },
	payer: id => { f.paidBy = id; document.querySelectorAll('[data-a="payer"]').forEach(b => b.classList.toggle('on', b.dataset.i === id)); },
	tick: id => {
		if (f.picked.has(id)) { if (f.picked.size === 1) throw new Error('Someone has to share it'); f.picked.delete(id); delete f.fixed[id]; } else f.picked.add(id);
		$('#app').innerHTML = step3();
	},
	amount: id => {
		const cur = bcur(), start = shareRows().rows.find(r => r.id === id).amount;
		pad = { id, cur, entry: String(toMajor(start, cur)), fresh: true };
		sheet(`<h3>${id === S.me.id ? 'Your share' : `${esc(nameOf(id))}&rsquo;s share`}</h3><p class="amount sm" id="padv"></p>${keysHtml('pkey', 'pdone', 'Save', 'pgo')}${id in f.fixed ? act('unfix', 'Back to even', 'ghost wide', id) : ''}`);
		padPaint();
	},
	pkey: k => { pad.entry = typeInto(pad.entry, k, digits(pad.cur), pad.fresh); pad.fresh = false; padPaint(); },
	pdone: () => {
		const v = settleOf(pad.entry);
		if (!(v > 0)) return;
		f.fixed[pad.id] = String(toMajor(toMinor(v, pad.cur), pad.cur));
		sheet();
		$('#app').innerHTML = step3();
	},
	reset: () => { f.picked = new Set(S.members.map(m => m.id)); f.fixed = {}; $('#app').innerHTML = step3(); },
	unfix: id => { delete f.fixed[id]; sheet(); $('#app').innerHTML = step3(); },
	save: async () => {
		const { rows } = shareRows(), typed = Object.keys(f.fixed).length;
		const split = typed ? { type: 'exact', shares: Object.fromEntries(rows.filter(r => r.on).map(r => [r.id, r.amount])) } : { type: 'even', members: rows.filter(r => r.on).map(r => r.id) };
		S = await api(`g/${gid()}/expenses/save`, { id: f.id, key: f.key, title: f.title.trim(), category: f.category, date: f.date, paidBy: f.paidBy, amount: amt(), currency: f.currency, convert: converting(), homeAmount: converting() ? total() : undefined, split });
		homeAt = 0;
		const edited = !!f.id;
		f = null; entry = '';
		go(edited ? `g/${gid()}/timeline` : `g/${gid()}`);
	},
	open: id => {
		const e = S.expenses.find(x => x.id === id), mayChange = (e.createdBy === S.me.id || S.me.organiser) && !ro() && !e.locked;
		sheet(`<h3>${esc(e.title)}</h3><p class="amount sm">${money(e.amount, e.currency)}</p>${e.currency !== e.bucket ? `<p class="dim">${money(e.bucketAmount, e.bucket)} at ${Number(e.rate.toPrecision(4))}</p>` : ''}
			<p class="dim">${esc(e.category)} · ${dayLabel(e.date)} · ${esc(who(e.paidBy))} paid</p>
			<div class="card">${e.shares.map(x => `<div class="person slim"><b class="grow">${esc(who(x.member))}</b><span>${money(x.amount, e.bucket)}</span></div>`).join('')}</div>
			${mayChange ? `<div class="duo">${act('edit', 'Edit', 'primary', id)}${act('ask-delete', 'Delete', 'danger', id)}</div>` : `${ro() ? '' : e.locked ? '<p class="dim small">Undo the conversion first.</p>' : `<p class="dim small">Only ${esc(nameOf(e.createdBy))} or an organiser can change this.</p>`}`}`);
	},
	edit: id => { f = fromExpense(S.expenses.find(x => x.id === id)); entry = f.amount; sheet(); go(`g/${gid()}/add/1`); },
	'ask-delete': id => sheet(`<h3>Delete this expense?</h3><div class="duo">${act('delete', 'Delete', 'danger', id)}${act('close', 'Keep', 'ghost')}</div>`),
	delete: async id => { S = await api(`g/${gid()}/expenses/delete`, { id }); homeAt = 0; sheet(); show(); },

	close: () => sheet(),



	doneall: async () => { S = await api(`g/${gid()}/status/done-all`, {}); show(); },
	done: async () => { S = await api(`g/${gid()}/status/done`, { done: !S.done.includes(S.me.id) }); show(); },
	archive: async () => { S = await api(`g/${gid()}/status/archive`, { archived: !ro() }); show(); },



	person: id => personSheet(personOf(id)),
	porg: async key => {
		const [person, group] = key.split('|'), now = personOf(person).groups.find(g => g.id === group).organiser;
		PEOPLE = await api('people/organiser', { person, group, organiser: !now });
		personSheet(personOf(person));
		repaintPeople();
	},
	'ask-delperson': id => {
		const p = personOf(id);
		sheet(p.groups.length
			? `<h3>Delete ${esc(p.name)}?</h3><p>${esc(p.name)} can&rsquo;t sign in or be added to groups. Their expenses, payments and balances stay as they are.</p><p class="dim small">Restore any time from Deleted.</p><div class="duo">${act('delperson', 'Delete', 'danger', id)}${act('close', 'Keep', 'ghost')}</div>`
			: `<h3>Delete ${esc(p.name)} for good?</h3><p>${esc(p.name)} isn&rsquo;t in any group. The name is free for anyone to use. This can&rsquo;t be undone.</p><div class="duo">${act('delperson', 'Delete for good', 'danger', id)}${act('close', 'Keep', 'ghost')}</div>`);
	},
	delperson: async id => {
		const r = await api('people/delete', { person: id });
		PEOPLE = r; sheet(); repaintPeople();
		toast(r.erased ? 'Deleted for good' : r.hiddenOnly ? 'Still has expenses, so the name stays hidden' : 'Deleted');
	},
	restoreperson: async id => { PEOPLE = await api('people/restore', { person: id }); sheet(); repaintPeople(); toast('Restored'); },
	'ask-delgroup': () => sheet(`<h3>Delete ${esc(S.group.name)}?</h3><p>Everyone loses access. Expenses and balances are kept, and an admin can restore it within 30 days.</p><div class="duo">${act('delgroup', 'Delete', 'danger')}${act('close', 'Keep', 'ghost')}</div>`),
	delgroup: async () => { await api(`g/${gid()}/status/delete`, {}); S = null; forgetHome(); sheet(); go(''); toast('Group deleted'); },
	restoregroup: async () => { S = await api(`g/${gid()}/status/restore`, {}); forgetHome(); show(); },
	info: () => go(`g/${gid()}/info`),

	profile: async () => {
		sheet(`<h3>Settings</h3><form data-form="myname" class="stack"><label>Your name<input name="name" value="${esc(ME.person.name)}" maxlength="24" required autocomplete="given-name"></label><button class="primary wide" type="submit">Save</button></form>${themePicker()}${DEMO ? `<div class="stack"><h3>Sample groups</h3>${act('demo-reset', 'Start again', 'ghost wide')}<p class="dim small">Replaces your sample groups.</p></div>` : ''}${invite ? act('invite', 'Copy invite', 'ghost wide') : ''}${act('signout', 'Sign out', 'ghost wide')}`);
	},


	theme: t => { setTheme(t); document.querySelectorAll('[data-a=theme]').forEach(b => b.setAttribute('aria-checked', b.dataset.i === t)); },

	alldays: () => {
		const ds = [...document.querySelectorAll('.day-sec')], open = !ds.every(d => d.open);
		ds.forEach(d => { d.open = open; });
		syncAllDays();
	},
	paid: async i => {
		const p = S.payments[i];
		try { S = await api(`g/${gid()}/payments/settle`, p); homeAt = 0; } catch (err) { refreshGroup(gid()); throw err; }
		show();
	},
	undo: async id => { S = await api(`g/${gid()}/payments/undo`, { id }); homeAt = 0; show(); },
	undoconv: async id => { S = await api(`g/${gid()}/conversions/undo`, { id }); homeAt = 0; show(); },
	convert: () => { cv = { to: home(), rates: {} }; cvPaint(); cvLoad(); },
	editrate: c => { cv.rates[c].edit = true; cvPaint(); document.querySelector(`[data-c="${c}"]`)?.focus(); },
	demo: () => loadDemo(),
	'demo-reset': () => loadDemo(),
	member: id => {
		const m = S.members.find(x => x.id === id), org = S.me.organiser;
		sheet(`<h3>${esc(m.name)}</h3><div class="stack"><form data-form="rename" data-id="${esc(id)}" class="inline-form"><input name="name" value="${esc(m.name)}" maxlength="24" required><button class="primary" type="submit">Rename</button></form>
			${org ? act('toggle-org', m.organiser ? 'Remove as organiser' : 'Make organiser', 'ghost wide', id) + act('ask-remove', 'Remove from group', 'danger wide', id) : ''}</div>`);
	},
	editgroup: () => {
		lastEmoji = S.group.emoji || DEFAULT_EMOJI;
		sheet(`<form data-form="editgroup" class="stack"><div class="namerow"><label class="iconfield"><span class="lbl">Icon</span><input class="emoji" name="emoji" data-on="emoji" value="${esc(lastEmoji)}" autocomplete="off" inputmode="text" spellcheck="false" aria-label="Icon, any emoji"></label>
			<label class="grow">Group name<input name="name" value="${esc(S.group.name)}" maxlength="24" required autocomplete="off" enterkeyhint="done" autofocus></label></div><button class="primary wide" type="submit">Save</button></form>`);
	},
	'toggle-org': async id => { const m = S.members.find(x => x.id === id); S = await api(`g/${gid()}/members/organiser`, { id, organiser: !m.organiser }); sheet(); show(); },
	'ask-remove': id => sheet(`<h3>Remove ${esc(S.members.find(x => x.id === id).name)}?</h3><div class="duo">${act('remove', 'Remove', 'danger', id)}${act('close', 'Keep', 'ghost')}</div>`),
	remove: async id => { S = await api(`g/${gid()}/members/remove`, { id }); sheet(); show(); },
	currencies: () => sheet(`<form data-form="currencies" class="stack"><h3>Currencies</h3><div class="chips">${CURRENCIES.filter(c => c !== S.group.currency).map(c => `<label class="chip"><input type="checkbox" name="cur" value="${c}"${S.group.currencies.includes(c) ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div><button class="primary wide" type="submit">Save</button></form>`),
	leave: async () => { await api(`g/${gid()}/members/leave`, {}); payerFilter = { group: '', id: '' }; S = null; forgetHome(); go(''); },
	showcode: (_, btn) => {
		const input = $('#code'), on = input.type === 'password';
		input.type = on ? 'text' : 'password';
		btn.firstChild.textContent = on ? 'Hide' : 'Show';
		btn.setAttribute('aria-label', on ? 'Hide code' : 'Show code');
	},
	invite: async (_, btn) => {
		try { await navigator.clipboard.writeText(`Join Share expenses: ${location.origin}\nCode: ${invite}`); } catch { return toast("Couldn't copy"); }
		btn.textContent = 'Invite copied';
		setTimeout(() => { btn.textContent = 'Copy invite'; }, 2500);
	},
	othercode: () => ACTIONS.signout(),
	togglenames: () => { if (namesOpen()) closeNames(); else { openNames(); $('#name').focus(); } },
	addname: async name => { named(await api('app/name', { name })); },
	pick: async id => { named(await api('app/name', { id })); },
	signout: async () => { await api('app/signout', {}).catch(() => {}); setToken(''); forgetAll(); sheet(); go(''); show(); },
};

const padPaint = () => { $('#padv').textContent = symText(pad.cur, pad.entry); $('#pgo').disabled = !(settleOf(pad.entry) > 0); };
/* Test version only: each visitor gets their own copy of the sample groups */
async function loadDemo() {
	await api('demo/start', {});
	S = null;
	forgetHome();
	sheet();
	go('');
}
/* The icon is one emoji, from the phone's emoji keyboard or typed. The newest one replaces the old. */
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[0-9#*]\uFE0F?\u20E3/u;
let lastEmoji = DEFAULT_EMOJI;
function oneEmoji(el) {
	const last = [...new Intl.Segmenter().segment(el.value)].map(x => x.segment).filter(x => EMOJI.test(x)).pop();
	if (last) lastEmoji = last;
	el.value = lastEmoji;
}
const syncAllDays = () => {
	const b = document.querySelector('[data-a=alldays]');
	if (b) b.textContent = [...document.querySelectorAll('.day-sec')].every(d => d.open) ? 'Collapse all' : 'Expand all';
};
document.addEventListener('toggle', e => { if (e.target.classList?.contains('day-sec')) syncAllDays(); if (e.target.id === 'htail' && !e.target.hasAttribute('data-forced')) homeTailOpen = e.target.open; }, true);
document.addEventListener('focusin', e => { if (e.target.classList?.contains('emoji')) e.target.select(); });
/* Sign-in errors sit under the field they belong to */
const INLINE = new Set(['code', 'newname']);
function fieldError(form, text) {
	const input = form.querySelector('input:not([tabindex="-1"])'), label = input.closest('label') ?? input.closest('.combo') ?? input.closest('.field');
	let e = form.querySelector('.err');
	if (!e) { e = document.createElement('p'); e.className = 'err'; e.id = `${form.dataset.form}-err`; e.setAttribute('role', 'alert'); label.after(e); }
	e.textContent = text;
	input.setAttribute('aria-invalid', 'true');
	input.setAttribute('aria-describedby', e.id);
	input.addEventListener('input', () => { e.remove(); input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }, { once: true });
	input.focus();
}
const FORMS = {
	next2: () => ACTIONS.next2(),
	create: async b => {
		const t = await api('groups/create', { name: b.name, emoji: b.emoji, currency: b.currency, currencies: [b.currency, ...[].concat(b.others ?? [])] });
		S = null;
		forgetHome();
		go(`g/${t.id}`);
	},
	code: async (b, form) => {
		const r = await api('app/code', { code: b.code });
		// Password managers save the code under this name, so the app code and the admin code are two entries
		form.elements.username.value = r.admin ? 'admin' : 'app';
		forgetAll(); setToken(r.token); ME = { admin: r.admin, person: null, people: r.people };
		history.replaceState(null, '', location.href);
		show();
	},
	newname: async b => {
		const typed = (b.name ?? '').trim().replace(/\s+/g, ' ');
		if (!typed) throw new Error('Pick or type a name');
		const same = ME.people.find(x => x.name.toLowerCase() === typed.toLowerCase());
		if (!same && ME.people.some(x => x.name.toLowerCase().startsWith(typed.toLowerCase()))) { openNames(); $('#names').querySelector('button')?.focus(); return; }
		const r = await api('app/name', same ? { id: same.id } : { name: typed });
		named(r);
	},

	myname: async b => {
		const r = await api('app/rename', { name: b.name });
		forgetAll();
		ME = r;
		sheet();
		show();
	},

	editgroup: async b => { S = await api(`g/${gid()}/group/save`, { name: b.name, emoji: b.emoji }); sheet(); show(); },
	addmember: async b => { S = await api(`g/${gid()}/members/add`, { name: b.name }); show(); },
	rename: async (b, form) => { S = await api(`g/${gid()}/members/rename`, { id: form.dataset.id, name: b.name }); sheet(); show(); },
	convertall: async () => {
		if (!cvReady()) throw new Error('Enter every rate');
		const rates = Object.fromEntries(cvSources().map(c => [c, cv.rates[c].value]));
		// The server refuses if the balances have moved since the rates were shown
		try { S = await api(`g/${gid()}/conversions/save`, { currency: cv.to, rates, seen: S.balances }); } catch (err) { if (err.status === 409) { cv = null; sheet(); refreshGroup(gid()); } throw err; }
		homeAt = 0;
		cv = null; sheet(); show();
	},
	currencies: async b => { S = await api(`g/${gid()}/currencies/save`, { currencies: [S.group.currency, ...[].concat(b.cur ?? [])] }); sheet(); show(); },
};
const INPUTS = {
	who: openNames,
	paidby: el => {
		payerFilter = { group: gid(), id: el.value };
		$('#timeline').outerHTML = timelineTab();
		$('[data-on=paidby]').focus();
		syncAllDays();
	},
	convto: el => { cv = { to: el.value, rates: {} }; cvPaint(); cvLoad(); document.querySelector('[data-on=convto]')?.focus(); },
	rate: el => {
		const v = Number(el.value.replace(',', '.')), r = cv.rates[el.dataset.c];
		r.value = v > 0 && v < 1e9 ? v : null; r.typed = true;
		$('#cvgo').disabled = !cvReady();
	},
	hsearch: el => { homeQuery = el.value; $('#hlist').innerHTML = homeList(); },
	hfilter: el => { homeFilter = el.value; $('#hlist').innerHTML = homeList(); },
	psearch: el => { pq = el.value; $('#plist').innerHTML = peopleList(); },
	title: el => { f.title = el.value; },
	date: el => { f.date = el.value || today(); },
	emoji: el => { oneEmoji(el); },
	main: el => {
		const ticked = [...document.querySelectorAll('#others input:checked')].map(i => i.value);
		$('#others').innerHTML = currencyChips(el.value);
		for (const i of document.querySelectorAll('#others input')) i.checked = ticked.includes(i.value);
	},
	convert: el => { f.convert = el.checked; f.home = ''; f.homeEdited = false; f.active = 'orig'; entryHome = ''; paint1(); if (f.convert) getRate(); },
};

const ONCE = new Set(['save', 'paid', 'undo', 'undoconv', 'delete', 'remove', 'done', 'doneall', 'toggle-org', 'delgroup', 'restoregroup', 'porg', 'delperson', 'restoreperson', 'demo', 'demo-reset']);
document.addEventListener('click', async e => {
	const el = e.target.closest('[data-a]');
	if (!el) return;
	// One tap at a time for actions that change data, so a double tap does it once
	const once = ONCE.has(el.dataset.a);
	if (once) { if (el.dataset.busy) return; el.dataset.busy = '1'; el.setAttribute('aria-disabled', 'true'); }
	try { await ACTIONS[el.dataset.a]?.(el.dataset.i, el); } catch (err) { toast(err.message); } finally { if (once) { delete el.dataset.busy; el.removeAttribute('aria-disabled'); } }
});
const fields = form => {
	const out = {};
	for (const [k, v] of new FormData(form)) out[k] = k in out ? [].concat(out[k], v) : v;
	return out;
};
document.addEventListener('submit', async e => {
	const form = e.target.closest('[data-form]');
	if (!form) return;
	e.preventDefault();
	const b = form.querySelector('[type=submit]');
	if (b) b.disabled = true;
	try { await FORMS[form.dataset.form]?.(fields(form), form); } catch (err) { INLINE.has(form.dataset.form) ? fieldError(form, err.message) : toast(err.message); } finally { if (b) b.disabled = false; }
});
for (const type of ['input', 'change']) {
	document.addEventListener(type, e => {
		const el = e.target.closest('[data-on]');
		if (!el) return;
		const isBox = ['checkbox', 'radio'].includes(el.type) || el.tagName === 'SELECT' || el.type === 'date';
		if (type === 'input' ? isBox : !isBox) return;
		INPUTS[el.dataset.on]?.(el);
	});
}
/* The arrow or tick on a phone keyboard does the screen's main action. Some keyboards send no normal Enter key, so check the key code and the line-break input as well. */
const isText = el => el?.tagName === 'INPUT' && !['checkbox', 'radio', 'date', 'button', 'submit'].includes(el.type);
const enter = el => el.closest('form')?.requestSubmit();
document.addEventListener('keydown', e => {
	if (!isText(e.target) || e.isComposing && e.keyCode !== 13) return;
	if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); enter(e.target); }
});
document.addEventListener('beforeinput', e => {
	if (isText(e.target) && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) { e.preventDefault(); enter(e.target); }
});
addEventListener('hashchange', show);
// The test banner and sample data switch come with the screen, not before it
const configDone = api('config').then(c => { $('#test').hidden = !c.test; DEMO = !!c.demo; }).catch(() => {});
show();
