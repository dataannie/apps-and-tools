import { $, esc, btn, sheet } from './ui.js';
import { api } from './api.js';
import { go, show } from './app.js';
import { press, evaluate } from './calc.js';
import { CATEGORIES } from './categories.js';
import { CURRENCIES } from './money.js';
import { splitEven } from './even.js';
import { digits, money, symbol, toMajor, toMinor } from './money.js';

export const handles = ([page, , sub]) => page === 'g' && ['add', 'details', 'expense'].includes(sub);

let state = null;
let entry = '';
/* The currency on the amount screen, until the form takes over */
let entryCur = '';
/* The form being filled in: strings as typed, and who shares */
let f = null;

const gid = () => location.hash.split('/')[1];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const when = date => new Date(date + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const name = (s, id) => s.members.find(m => m.id === id)?.name ?? 'Someone';
const canChange = (s, e) => s.me.organiser || e.createdBy === s.me.id;

/* The Expenses tab */
export function tab(s, id) {
	const totals = {};
	for (const e of s.expenses) totals[e.bucket] = (totals[e.bucket] ?? 0) + e.bucketAmount;
	const total = Object.entries(totals).map(([c, n]) => money(n, c)).join(' + ');
	return `${s.expenses.length ? `<p class="hint">${s.expenses.length} expense${s.expenses.length > 1 ? 's' : ''} · ${total} in total</p>
		<div class="list">${s.expenses.map(e => {
		const mine = e.shares.find(x => x.member === s.me.id)?.amount;
		return `<a class="row" href="#g/${esc(id)}/expense/${esc(e.id)}"><span class="cat">${esc(e.category[0])}</span>
			<span class="grow"><b>${esc(e.title)}</b><small>${esc(name(s, e.paidBy))} paid · ${when(e.date)}</small></span>
			<span class="amt">${money(e.amount, e.currency)}<small>${e.currency !== e.bucket ? `${money(e.bucketAmount, e.bucket)} · ` : ''}${mine ? `You owe ${money(mine, e.bucket)}` : 'Not in it'}</small></span></a>`;
	}).join('')}</div>` : '<p class="hint">No expenses yet.</p>'}
		<a class="fab" href="#g/${esc(id)}/add">+ Add expense</a>`;
}

const keys = [['7', '8', '9', '÷'], ['4', '5', '6', '×'], ['1', '2', '3', '−'], ['.', '0', 'back', '+']];

function calc(s, id) {
	const key = k => `<button type="button" data-a="key" data-i="${k}" class="${'+−×÷'.includes(k) ? 'op' : ''}"${k === 'back' ? ' aria-label="Delete"' : ''}>${k === 'back' ? '&#9003;' : k}</button>`;
	return `<section class="calc"><div class="top"><a class="close" href="#g/${esc(id)}" aria-label="Close">&times;</a>${btn('currency', esc(entryCur) + ' &#9662;', 'cur', '', 'Change currency')}</div>
		<div class="ask"><h1>Let's <span>split</span></h1><p id="amount" class="amount"></p><p id="preview" class="hint"></p></div>
		<div class="keys">${keys.flat().map(key).join('')}${btn('next', 'Next', 'next')}</div></section>`;
}

const shown = () => {
	const cur = entryCur, value = evaluate(entry);
	$('amount').textContent = symbol(cur) + (symbol(cur).length > 1 ? ' ' : '') + (entry || '0').replace('-', '−');
	$('preview').textContent = value !== null && /[+\-×÷]/.test(entry) ? `= ${money(toMinor(value, cur), cur)}` : '';
};

/* Set up the form from an expense, or from a new amount */
function formFor(s, e, amount = '', currency = s.group.currency) {
	const home = s.group.currency;
	if (!e) {
		return { amount, currency, convert: false, home: '', homeEdited: false, rate: null, title: '', category: 'Food', date: today(), paidBy: s.me.id, mode: 'even', picked: new Set(s.members.map(m => m.id)), exact: {} };
	}
	const ids = e.shares.map(x => x.member), even = splitEven(e.bucketAmount, s.members.map(m => m.id).filter(id => ids.includes(id)));
	const isEven = even.every(x => e.shares.find(y => y.member === x.member)?.amount === x.amount);
	const convert = e.currency !== e.bucket;
	return {
		id: e.id, amount: String(toMajor(e.amount, e.currency)), currency: e.currency, convert, home: convert ? String(toMajor(e.bucketAmount, home)) : '', homeEdited: convert, rate: e.rate,
		title: e.title, category: e.category, date: e.date, paidBy: e.paidBy, mode: isEven ? 'even' : 'exact', picked: new Set(ids),
		exact: Object.fromEntries(e.shares.map(x => [x.member, String(toMajor(x.amount, e.bucket))])),
	};
}

const minor = (text, cur) => {
	const n = Number(String(text).trim());
	return String(text).trim() && Number.isFinite(n) && n >= 0 ? toMinor(n, cur) : 0;
};

const foreign = () => f.currency !== state.group.currency;
const converting = () => foreign() && f.convert;
/* What the balances count this expense in */
const bucket = () => (foreign() && !f.convert ? f.currency : state.group.currency);
const bucketMinor = () => (converting() ? minor(f.home, state.group.currency) : minor(f.amount, f.currency));

function splitHtml() {
	const cur = bucket(), total = bucketMinor();
	if (f.mode === 'even') {
		const ids = state.members.map(m => m.id).filter(id => f.picked.has(id)), shares = splitEven(total, ids.length ? ids : ['']);
		return state.members.map(m => `<label class="check"><input type="checkbox" data-on="pick" value="${esc(m.id)}"${f.picked.has(m.id) ? ' checked' : ''}>
			<span>${esc(m.name)}</span><b>${f.picked.has(m.id) ? money(shares.find(x => x.member === m.id).amount, cur) : ''}</b></label>`).join('');
	}
	return state.members.map(m => `<label class="check"><span>${esc(m.name)}</span>
		<input data-on="exact" data-id="${esc(m.id)}" inputmode="decimal" value="${esc(f.exact[m.id] ?? '')}" placeholder="0" aria-label="${esc(m.name)}'s share"></label>`).join('') + '<p id="left" class="hint"></p>';
}

const left = () => {
	const el = $('left');
	if (!el) return;
	const cur = bucket(), rest = bucketMinor() - state.members.reduce((sum, m) => sum + minor(f.exact[m.id], cur), 0);
	el.textContent = rest === 0 ? 'All shared out' : rest > 0 ? `${money(rest, cur)} left to share` : `${money(-rest, cur)} too much`;
	el.className = rest === 0 ? 'hint' : 'hint warn';
};
const redraw = () => {
	$('split').innerHTML = splitHtml();
	left();
};

function rateText() {
	if (f.rate === undefined) return 'Getting the rate…';
	if (f.rate === null && !f.home) return "Couldn't get the rate. Type the amount.";
	const home = minor(f.home, state.group.currency), amount = minor(f.amount, f.currency);
	const rate = home && amount ? toMajor(home, state.group.currency) / toMajor(amount, f.currency) : f.rate;
	return rate ? `1 ${f.currency} = ${Number(rate.toPrecision(4))} ${state.group.currency}${f.homeEdited ? '' : ' today'}` : '';
}

/* Fill in the home amount from today's rate, unless it was typed */
const suggest = () => {
	if (!converting() || f.homeEdited || !f.rate) return;
	const home = state.group.currency;
	f.home = f.amount.trim() ? String(toMajor(toMinor(Number(f.amount) * f.rate, home), home)) : '';
	const box = document.querySelector('[name=home]');
	if (box) box.value = f.home;
};

async function getRate() {
	const mine = f, from = f.currency;
	f.rate = undefined;
	try {
		const r = await api(`g/${gid()}/rate?from=${from}&to=${state.group.currency}`);
		if (f === mine && f.currency === from) f.rate = r.rate;
	} catch {
		if (f === mine && f.currency === from) f.rate = null;
	}
	if (f !== mine || f.currency !== from) return;
	suggest();
	$('rate') && ($('rate').textContent = rateText());
	redraw();
}

const again = () => {
	$('app').innerHTML = form(state, gid(), f.id && state.expenses.find(x => x.id === f.id));
};

function form(s, id, e) {
	const cur = s.group.currency;
	return `<section class="screen"><a class="back" href="#g/${esc(id)}">&lsaquo; ${e ? 'Cancel' : 'Expenses'}</a><h1>${e ? 'Edit expense' : 'New expense'}</h1>
		<form data-form="save" class="stack">
			<div class="pair"><label>Amount<input name="amount" data-on="amount" inputmode="decimal" value="${esc(f.amount)}" required></label>
			<label>Currency<select name="currency" data-on="currency">${CURRENCIES.map(c => `<option${c === f.currency ? ' selected' : ''}>${c}</option>`).join('')}</select></label></div>
			${foreign() ? `<fieldset><div class="chips"><label class="chip"><input type="radio" name="convert" data-on="convert" value=""${f.convert ? '' : ' checked'}><span>Keep in ${esc(f.currency)}</span></label>
				<label class="chip"><input type="radio" name="convert" data-on="convert" value="1"${f.convert ? ' checked' : ''}><span>Convert to ${esc(cur)}</span></label></div>
				${f.convert ? `<label>Amount in ${esc(cur)}<input name="home" data-on="home" inputmode="decimal" value="${esc(f.home)}"></label><p id="rate" class="hint">${rateText()}</p>` : ''}</fieldset>` : ''}
			<label>Title<input name="title" data-on="title" maxlength="40" value="${esc(f.title)}" placeholder="Dinner" required autocomplete="off"></label>
			<fieldset><legend>Category</legend><div class="chips">${CATEGORIES.map(c => `<label class="chip"><input type="radio" name="category" data-on="category" value="${c}"${c === f.category ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div></fieldset>
			<label>Date<input type="date" name="date" data-on="date" value="${esc(f.date)}" required></label>
			<label>Paid by<select name="paidBy" data-on="paidBy">${s.members.map(m => `<option value="${esc(m.id)}"${m.id === f.paidBy ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
			<fieldset><legend>Split${bucket() !== cur ? ` (in ${esc(bucket())})` : ''}</legend>
				<div class="chips"><label class="chip"><input type="radio" name="mode" data-on="mode" value="even"${f.mode === 'even' ? ' checked' : ''}><span>Even</span></label>
				<label class="chip"><input type="radio" name="mode" data-on="mode" value="exact"${f.mode === 'exact' ? ' checked' : ''}><span>Exact amounts</span></label></div>
				<div id="split" class="stack">${splitHtml()}</div></fieldset>
			<button type="submit" class="big">Save</button>
			${e ? btn('delete', 'Delete expense', 'big danger') : ''}
		</form></section>`;
}

function view(s, id, e) {
	return `<section class="screen"><a class="back" href="#g/${esc(id)}">&lsaquo; Expenses</a><h1>${esc(e.title)}</h1>
		<div class="card"><p class="amount-sm">${money(e.amount, e.currency)}</p><p class="hint">${esc(e.category)} · ${when(e.date)} · ${esc(name(s, e.paidBy))} paid</p>${e.currency !== e.bucket ? `<p class="hint">Converted: ${money(e.bucketAmount, e.bucket)}</p>` : ''}</div>
		<div class="list">${e.shares.map(x => `<div class="row"><b>${esc(name(s, x.member))}</b><span>${money(x.amount, e.bucket)}</span></div>`).join('')}</div>
		<p class="hint">Only ${esc(name(s, e.createdBy))} or an organiser can change this.</p></section>`;
}

/* Runs once the page is drawn */
export const after = ([, , sub]) => sub === 'add' && shown();

export async function draw([, id, sub, eid]) {
	state = await api(`g/${id}/state`);
	if (sub === 'add') {
		entry = '';
		entryCur = state.group.currency;
		return calc(state, id);
	}
	if (sub === 'details') {
		if (!f || f.id) return go(`g/${id}/add`);
		return form(state, id);
	}
	const e = state.expenses.find(x => x.id === eid);
	if (!e) return go(`g/${id}`);
	if (!canChange(state, e)) return view(state, id, e);
	f = formFor(state, e);
	return form(state, id, e);
}

export const actions = {
	key: k => {
		entry = press(entry, k, digits(entryCur));
		shown();
	},
	next: () => {
		const value = evaluate(entry);
		if (!value || value <= 0) throw new Error('Enter an amount');
		f = formFor(state, null, String(toMajor(toMinor(value, entryCur), entryCur)), entryCur);
		if (converting()) getRate();
		go(`g/${gid()}/details`);
	},
	currency: () => sheet(`<div class="stack"><h2>Currency</h2><div class="chips">${CURRENCIES.map(c => btn('set-currency', c, `pill${c === entryCur ? ' on' : ''}`, c)).join('')}</div></div>`),
	'set-currency': c => {
		entryCur = c;
		// Fewer digits may be allowed after the point in the new currency, such as none for yen
		entry = entry.replace(/\d*\.\d*/g, n => (digits(c) ? n.slice(0, n.indexOf('.') + 1 + digits(c)) : n.slice(0, n.indexOf('.'))));
		sheet();
		shown();
		document.querySelector('.cur').innerHTML = esc(c) + ' &#9662;';
	},
	delete: () => sheet(`<div class="stack"><h2>Delete this expense?</h2>${btn('delete-yes', 'Delete', 'big danger')}${btn('close', 'Cancel', 'link')}</div>`),
	'delete-yes': async () => {
		await api(`g/${gid()}/expenses/delete`, { id: f.id });
		sheet();
		go(`g/${gid()}`);
	},
	close: () => sheet(),
};

export const inputs = {
	amount: el => {
		f.amount = el.value;
		suggest();
		redraw();
		$('rate') && ($('rate').textContent = rateText());
	},
	currency: el => {
		f.currency = el.value;
		f.home = '';
		f.homeEdited = false;
		f.convert = f.convert && foreign();
		f.rate = null;
		again();
		if (converting()) getRate();
	},
	convert: el => {
		f.convert = !!el.value;
		f.home = '';
		f.homeEdited = false;
		again();
		if (converting()) getRate();
	},
	home: el => {
		f.home = el.value;
		f.homeEdited = !!el.value.trim();
		if (!f.homeEdited) suggest();
		$('rate').textContent = rateText();
		redraw();
	},
	title: el => { f.title = el.value; },
	category: el => { f.category = el.value; },
	date: el => { f.date = el.value; },
	paidBy: el => { f.paidBy = el.value; },
	mode: el => { f.mode = el.value; redraw(); },
	pick: el => { el.checked ? f.picked.add(el.value) : f.picked.delete(el.value); redraw(); },
	exact: el => { f.exact[el.dataset.id] = el.value; left(); },
};

export const forms = {
	save: async () => {
		const cur = bucket(), amount = minor(f.amount, f.currency);
		const split = f.mode === 'even' ? { type: 'even', members: [...f.picked] } : { type: 'exact', shares: Object.fromEntries(state.members.map(m => [m.id, minor(f.exact[m.id], cur)])) };
		await api(`g/${gid()}/expenses/save`, {
			id: f.id, title: f.title, category: f.category, date: f.date, paidBy: f.paidBy, amount, currency: f.currency, split,
			...(converting() && { convert: true, homeAmount: minor(f.home, state.group.currency) }),
		});
		f = null;
		go(`g/${gid()}`);
	},
};
