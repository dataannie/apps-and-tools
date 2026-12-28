import { api } from './api.js';
import { groups, remember, forget } from './store.js';
import { money, symbol, digits, toMinor, toMajor, CURRENCIES } from './money.js';
import { press, evaluate } from './calc.js';
import { splitEven } from './even.js';
import { CATEGORIES } from './categories.js';

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = {
	back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
	cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
	people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 010 5.6M18 14c1.8.6 3 2.2 3 5"/>',
	pie: '<path d="M12 3v9h9"/><path d="M20.5 15A9 9 0 119 3.5"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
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

/* ---------- one name for this device ---------- */
const NAMEKEY = 'share-expenses-name';
const myName = () => { try { return localStorage.getItem(NAMEKEY) || ''; } catch { return ''; } };
const saveName = n => { try { localStorage.setItem(NAMEKEY, n); } catch {} };



/* ---------- state ---------- */
let S = null, f = null, entry = '', entryHome = '', pad = null, fresh1 = false;
const gid = () => location.hash.split('/')[1];
const go = path => { if (location.hash.slice(1) === path) show(); else location.hash = path; };
const nameOf = id => S.members.find(m => m.id === id)?.name ?? 'Someone';
const who = (id, cap = true) => (id === S.me.id ? (cap ? 'You' : 'you') : nameOf(id));
const home = () => S.group.currency;
const net = id => Object.entries(S.balances).map(([c, by]) => [c, by[id] ?? 0]).filter(([, n]) => n);
const involved = p => S.me.organiser || S.me.id === p.from || S.me.id === p.to;

/* ---------- screens ---------- */
const head = (left, title, right = '') => `<header class="hd">${left}<h2>${esc(title)}</h2><div class="right">${right}</div></header>`;

const cog = () => '';
const backTo = (href, name = 'back') => `<a class="ib" href="${href}" aria-label="${name === 'close' ? 'Close' : 'Back'}">${icon(name)}</a>`;

const STATUS = { active: 'Active', ready: 'Ready to settle', settled: 'Settled', archived: 'Archived' };
const RANK = { active: 0, ready: 1, settled: 2, archived: 3 };
let homeFilter = 'all', homeStates = [];
const pill = st => `<span class="status st-${st}">${STATUS[st]}</span>`;
function homeScreen() {
	const list = [...homeStates].sort((a, b) => a.group.name.localeCompare(b.group.name)).filter(st => homeFilter === 'all' || st.status === homeFilter);
	const chips = '';
	return `<main class="screen"><header class="hd home"><h1>Share expenses</h1><div class="right">${cog()}</div></header>
		${chips && homeStates.length ? `<div class="chips" role="group" aria-label="Filter">${chips}</div>` : ''}
		<div class="stack">${list.length ? list.map(st => `<a class="row-card" href="#g/${esc(st.group.id)}"><span class="tile">${esc(st.group.emoji || '💸')}</span><b>${esc(st.group.name)}</b>${''}</a>`).join('') : `<p class="dim">${homeStates.length ? `No ${STATUS[homeFilter].toLowerCase()} groups.` : 'No groups yet.'}</p>`}</div>
		<div class="duo"><a class="ghost" href="#new">New group</a><a class="ghost" href="#join">Join with code</a></div></main>`;
}

const currencyChips = main => CURRENCIES.filter(c => c !== main).map(c => `<label class="chip"><input type="checkbox" name="others" value="${c}"><span>${c}</span></label>`).join('');
const createScreen = () => (lastEmoji = DEFAULT_EMOJI, `<main class="screen">${head(backTo('#'), 'New group')}
	<form data-form="create" class="stack">
		<div class="namerow"><label class="iconfield"><span class="lbl">Icon</span><input class="emoji" name="emoji" data-on="emoji" value="${esc(lastEmoji)}" autocomplete="off" inputmode="text" spellcheck="false" aria-label="Icon, any emoji"></label>
		<label class="grow">Group name<input name="name" maxlength="24" required autocomplete="off" placeholder="Japan trip" enterkeyhint="next"></label></div>
		<label>Main currency<select name="currency" data-on="main">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label>
		<details class="more"><summary>Other currencies</summary><div class="chips" id="others">${currencyChips('AUD')}</div></details>
		<button class="primary wide" type="submit">Create group</button></form></main>`);

const joinScreen = () => `<main class="screen">${head(backTo('#'), 'Join a group')}
	<form data-form="lookup" class="stack"><label>Group code<input name="code" autocomplete="off" autocapitalize="characters" required placeholder="JAPAN7"></label><button class="primary wide" type="submit">Continue</button></form></main>`;
const namesScreen = r => `<main class="screen">${head(backTo(pending?.ref?.group ? '#' : '#join'), r.group.name)}
	<div class="stack"><p class="dim">Who are you?</p>${r.members.map(m => act('joinas', `<b>${esc(m.name)}</b>`, 'row-card', m.id)).join('')}
	<form data-form="joinnew" class="inline-form"><input name="name" maxlength="24" placeholder="Not listed? Type your name" value="${esc(r.members.some(m => m.name.toLowerCase() === myName().toLowerCase()) ? '' : myName())}" required><button class="primary" type="submit">Join</button></form></div></main>`;

/* The group: Balances and Timeline, with the bottom bar */
function bar(tab) {
	const g = gid();
	return `<nav class="bar" aria-label="Group"><a href="#g/${g}"${tab === 'balances' ? ' aria-current="page"' : ''}>Balances</a>
		${'<span></span>'}
		<a href="#g/${g}/timeline"${tab === 'timeline' ? ' aria-current="page"' : ''}>Timeline</a></nav>`;
}
const ro = () => S.status === 'archived';

const mineLine = () => {
	const parts = net(S.me.id);
	if (!parts.length) return '<span class="dim">You&rsquo;re even</span>';
	return parts.map(([c, n]) => `<span class="${n > 0 ? 'pos' : 'neg'}">${n > 0 ? 'You&rsquo;re owed' : 'You owe'} <b>${money(Math.abs(n), c)}</b></span>`).join('');
};
const groupHead = (tab) => `<header class="hd">${backTo('#')}<button type="button" class="title" data-a="info" aria-label="${esc(S.group.name)}, members and details">${esc(S.group.name)} &rsaquo;</button><div class="right">${cog()}</div></header>
	<p class="mine">${mineLine()}</p>`;

function balancesTab() {
	const row = (p, i, mine) => `<div class="pay"><div class="route"><span><b>${esc(who(p.from))}</b> pay${p.from === S.me.id ? '' : 's'} <b>${esc(who(p.to, false))}</b></span><strong class="due${mine && p.from === S.me.id ? ' neg' : mine ? ' pos' : ''}">${mine ? (p.from === S.me.id ? '−' : '+') : ''}${money(p.amount, p.currency)}</strong></div>${involved(p) && !ro() ? act('paid', 'Paid', 'primary sm', i) : ''}</div>`;
	const all = S.payments.map((p, i) => ({ p, i, mine: p.from === S.me.id || p.to === S.me.id }));
	const mine = all.filter(x => x.mine), others = all.filter(x => !x.mine);
	const list = (items, title) => (items.length ? `${title ? `<h3>${title}</h3>` : ''}<div class="card">${items.map(x => row(x.p, x.i, x.mine)).join('')}</div>` : '');
	const done = S.settled.length ? `<details class="more" open><summary>Paid (${S.settled.length})</summary>${S.settled.map(p => `<div class="pay done"><div class="route"><span><b>${esc(who(p.from))}</b> paid <b>${esc(who(p.to, false))}</b></span><strong class="due">${money(p.amount, p.currency)}</strong></div>${(S.me.organiser || p.from === S.me.id || p.to === S.me.id) && !ro() ? act('undo', 'Undo', 'ghost sm', p.id) : ''}</div>`).join('')}</details>` : '';
	const body = all.length ? list(mine, '') + list(others, mine.length ? 'Others' : '') : !S.expenses.length ? '' : `<div class="settled"><span class="tick">${icon('check')}</span><b>All settled</b><span class="dim">Nobody owes anything.</span></div>`;
	return `<section>${''}${body}${done}</section>`;
}

function timelineTab() {
	const items = [
		...S.expenses.map(e => ({ day: e.date, at: e.at ?? 0, e })),
		...S.settled.map(p => ({ day: new Date(p.at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), at: p.at, p })),
	].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.at - a.at));
	if (!items.length) return '<section><p class="empty">No expenses yet.<br>Tap + to add one.</p></section>';
	let last = '';
	return `<section>${items.map(it => {
		const label = it.day !== last ? `<h3 class="day">${dayLabel(it.day)}</h3>` : '';
		last = it.day;
		if (it.e) {
			const e = it.e, conv = e.currency !== e.bucket;
			return label + act('open', `<span class="tile">${EMO[e.category] ?? '✨'}</span><span class="grow"><b>${esc(e.title)}</b><small>${esc(who(e.paidBy))} paid${e.paidBy === S.me.id ? '' : ''}</small></span><span class="end"><b>${money(e.amount, e.currency)}</b>${conv ? `<small>${money(e.bucketAmount, e.bucket)}</small>` : ''}</span>`, 'item', e.id);
		}
		const p = it.p;
		return label + `<div class="item pdone"><span class="tile ok">${icon('check')}</span><span class="grow"><b>${esc(who(p.from))} paid ${esc(who(p.to, false))}</b></span><span class="end"><b>${money(p.amount, p.currency)}</b></span></div>`;
	}).join('')}</section>`;
}


function infoScreen() {
	const org = S.me.organiser && !ro(), g = S.group;
	return `<main class="screen">${head(backTo(`#g/${g.id}`), 'Group', cog())}
		<h3>Members</h3><div class="card">${S.members.map(m => `<div class="person slim"><b class="grow">${esc(m.id === S.me.id ? `${m.name} (you)` : m.name)}</b>${m.organiser ? '<span class="tag">Organiser</span>' : ''}${(org || m.id === S.me.id) && !ro() ? act('member', icon('more'), 'ib', m.id, 'Member options') : ''}</div>`).join('')}</div>
		${org ? `<form data-form="addmember" class="inline-form"><input name="name" enterkeyhint="done" maxlength="24" placeholder="Add a member" required autocomplete="off"><button class="primary" type="submit">Add</button></form>` : ''}
		<h3>Invite</h3>${`<div class="card code"><span>${esc(g.code)}</span>${act('copy', 'Copy', 'ghost sm')}</div>`}
		<h3>Currencies</h3><div class="chips">${g.currencies.map(c => `<span class="chip fixed on"><span>${c}${c === g.currency ? ' · main' : ''}</span></span>`).join('')}</div>${org ? act('currencies', 'Change currencies', 'ghost sm mt') : ''}
		${''}${act('leave', 'Leave group', 'danger wide')}</main>`;
}


/* ---------- routing ---------- */
async function show() {
	const p = location.hash.slice(1).split('/');
	try {
		let html = '', after;
		if (p[0] === 'new') html = createScreen();
		
		else if (p[0] === 'join') html = joinScreen();
		else if (p[0] === 'g') {
			if (!S || S.group.id !== p[1] || p[2] !== 'add') S = await api(`g/${p[1]}/state`);
			remember(p[1], undefined, S.group.name, S.group.emoji);
			if (!myName()) saveName(S.me.name);
			{
				f = null;
				if (p[2] === 'info') html = infoScreen();
				else {
					const tab = p[2] === 'timeline' ? 'timeline' : 'balances';
					html = `<main class="screen grp">${groupHead(tab)}${tab === 'timeline' ? timelineTab() : balancesTab()}</main>${bar(tab)}`;
				}
			}
		} else { homeStates = (await Promise.all(groups().map(g => api(`g/${g.id}/state`).catch(() => null)))).filter(Boolean); html = homeScreen(); }
		$('#app').innerHTML = html;
		after?.();
		scrollTo(0, 0);
	} catch (err) {
		
		if (err.status === 401) return go('');
		if (p[0] === 'j') { toast(err.message); return go(''); }
		toast(err.message);
	}
}

/* ---------- actions ---------- */
const ACTIONS = {

	close: () => sheet(),


	info: () => go(`g/${gid()}/info`),

	paid: async i => { const p = S.payments[i]; S = await api(`g/${gid()}/payments/settle`, p); show(); },
	undo: async id => { S = await api(`g/${gid()}/payments/undo`, { id }); show(); },
	copy: async () => { try { await navigator.clipboard.writeText(`${S.group.code}`); toast('Code copied'); } catch { toast(`Code: ${S.group.code}`); } },
	member: id => {
		const m = S.members.find(x => x.id === id), org = S.me.organiser;
		sheet(`<h3>${esc(m.name)}</h3><div class="stack"><form data-form="rename" data-id="${esc(id)}" class="inline-form"><input name="name" value="${esc(m.name)}" maxlength="24" required><button class="primary" type="submit">Rename</button></form>
			${org ? act('toggle-org', m.organiser ? 'Remove as organiser' : 'Make organiser', 'ghost wide', id) + act('remove', 'Remove from group', 'danger wide', id) : ''}</div>`);
	},
	'toggle-org': async id => { const m = S.members.find(x => x.id === id); S = await api(`g/${gid()}/members/organiser`, { id, organiser: !m.organiser }); sheet(); show(); },
	remove: async id => { S = await api(`g/${gid()}/members/remove`, { id }); sheet(); show(); },
	currencies: () => sheet(`<form data-form="currencies" class="stack"><h3>Currencies</h3><div class="chips">${CURRENCIES.filter(c => c !== S.group.currency).map(c => `<label class="chip"><input type="checkbox" name="cur" value="${c}"${S.group.currencies.includes(c) ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div><button class="primary wide" type="submit">Save</button></form>`),
	leave: () => { forget(gid()); S = null; go(''); },
	joinas: async id => { const r = pending; const t = await api('groups/join', { ...r.ref, id }); remember(t.id, t.token, r.group.name, r.group.emoji); go(`g/${t.id}`); },
};


let pending = null, asked = null;
/* The name is asked once, the first time it is needed */
const askName = next => {
	asked = next;
	sheet(`<form data-form="firstname" class="stack"><h3>Your name</h3><input name="name" maxlength="24" required autofocus autocomplete="given-name" enterkeyhint="done" aria-label="Your name"><button class="primary wide" type="submit">Continue</button></form>`);
};
/* The icon is one emoji, from the phone's emoji keyboard or typed. The newest one replaces the old. */
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[0-9#*]\uFE0F?\u20E3/u;
let lastEmoji = DEFAULT_EMOJI;
function oneEmoji(el) {
	const last = [...new Intl.Segmenter().segment(el.value)].map(x => x.segment).filter(x => EMOJI.test(x)).pop();
	if (last) lastEmoji = last;
	el.value = lastEmoji;
}
document.addEventListener('focusin', e => { if (e.target.classList?.contains('emoji')) e.target.select(); });
const FORMS = {
	create: async b => {
		if (!myName()) return askName(() => FORMS.create(b));
		const t = await api('groups/create', { name: b.name, me: myName(), emoji: b.emoji, currency: b.currency, currencies: [b.currency, ...[].concat(b.others ?? [])] });
		remember(t.id, t.token, b.name.trim(), b.emoji);
		S = null;
		go(`g/${t.id}`);
	},
	firstname: async b => {
		const name = b.name.trim();
		if (!name) throw new Error('Add a name');
		saveName(name);
		sheet();
		await asked?.();
	},
	lookup: async b => { const r = await api('groups/lookup', { code: b.code }); pending = { ...r, ref: { code: b.code } }; $('#app').innerHTML = namesScreen(r); },
	joinnew: async b => { const t = await api('groups/join', { ...pending.ref, name: b.name }); if (!myName()) saveName(b.name.trim()); remember(t.id, t.token, pending.group.name, pending.group.emoji); go(`g/${t.id}`); },

	addmember: async b => { S = await api(`g/${gid()}/members/add`, { name: b.name }); show(); },
	rename: async (b, form) => { S = await api(`g/${gid()}/members/rename`, { id: form.dataset.id, name: b.name }); sheet(); show(); },
	currencies: async b => { S = await api(`g/${gid()}/currencies/save`, { currencies: [S.group.currency, ...[].concat(b.cur ?? [])] }); sheet(); show(); },
};
const INPUTS = {
	emoji: el => { oneEmoji(el); },
	main: el => {
		const ticked = [...document.querySelectorAll('#others input:checked')].map(i => i.value);
		$('#others').innerHTML = currencyChips(el.value);
		for (const i of document.querySelectorAll('#others input')) i.checked = ticked.includes(i.value);
	},
};

document.addEventListener('click', async e => {
	const el = e.target.closest('[data-a]');
	if (!el) return;
	try { await ACTIONS[el.dataset.a]?.(el.dataset.i, el); } catch (err) { toast(err.message); }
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
	try { await FORMS[form.dataset.form]?.(fields(form), form); } catch (err) { toast(err.message); } finally { if (b) b.disabled = false; }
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
let lastEnter = 0;
const enter = el => {
	const form = el.closest('form');
	if (!form || Date.now() - lastEnter < 300) return;
	lastEnter = Date.now();
	form.requestSubmit();
};
document.addEventListener('keydown', e => {
	if (!isText(e.target) || e.isComposing && e.keyCode !== 13) return;
	if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); enter(e.target); }
});
document.addEventListener('beforeinput', e => {
	if (isText(e.target) && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) { e.preventDefault(); enter(e.target); }
});
addEventListener('hashchange', show);
api('config').then(c => { $('#test').hidden = !c.test; }, () => {});
show();
