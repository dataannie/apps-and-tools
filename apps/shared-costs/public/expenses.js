import { $, esc, btn, sheet } from './ui.js';
import { api } from './api.js';
import { go, show } from './app.js';
import { press, evaluate } from './calc.js';
import { CATEGORIES } from './categories.js';
import { splitEven } from './even.js';
import { digits, money, symbol, toMajor, toMinor } from './money.js';

export const handles = ([page, , sub]) => page === 'g' && ['add', 'details', 'expense'].includes(sub);

let state = null;
let entry = '';
/* The form being filled in: strings as typed, and who shares */
let f = null;

const gid = () => location.hash.split('/')[1];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const when = date => new Date(date + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const name = (s, id) => s.members.find(m => m.id === id)?.name ?? 'Someone';
const canChange = (s, e) => s.me.organiser || e.createdBy === s.me.id;

/* The Expenses tab */
export function tab(s, id) {
	const cur = s.group.currency, total = s.expenses.reduce((sum, e) => sum + e.bucketAmount, 0);
	return `${s.expenses.length ? `<p class="hint">${s.expenses.length} expense${s.expenses.length > 1 ? 's' : ''} · ${money(total, cur)} in total</p>
		<div class="list">${s.expenses.map(e => {
		const mine = e.shares.find(x => x.member === s.me.id)?.amount;
		return `<a class="row" href="#g/${esc(id)}/expense/${esc(e.id)}"><span class="cat">${esc(e.category[0])}</span>
			<span class="grow"><b>${esc(e.title)}</b><small>${esc(name(s, e.paidBy))} paid · ${when(e.date)}</small></span>
			<span class="amt">${money(e.amount, e.currency)}<small>${mine ? `You owe ${money(mine, e.bucket)}` : 'Not in it'}</small></span></a>`;
	}).join('')}</div>` : '<p class="hint">No expenses yet.</p>'}
		<a class="fab" href="#g/${esc(id)}/add">+ Add expense</a>`;
}

const keys = [['7', '8', '9', '÷'], ['4', '5', '6', '×'], ['1', '2', '3', '−'], ['.', '0', 'back', '+']];

function calc(s, id) {
	const key = k => `<button type="button" data-a="key" data-i="${k}" class="${'+−×÷'.includes(k) ? 'op' : ''}"${k === 'back' ? ' aria-label="Delete"' : ''}>${k === 'back' ? '&#9003;' : k}</button>`;
	return `<section class="calc"><a class="close" href="#g/${esc(id)}" aria-label="Close">&times;</a>
		<div class="ask"><h1>Let's <span>split</span></h1><p id="amount" class="amount"></p><p id="preview" class="hint"></p></div>
		<div class="keys">${keys.flat().map(key).join('')}${btn('next', 'Next', 'next')}</div></section>`;
}

const shown = () => {
	const cur = state.group.currency, value = evaluate(entry);
	$('amount').textContent = symbol(cur) + (entry || '0').replace('-', '−');
	$('preview').textContent = value !== null && /[+\-×÷]/.test(entry) ? `= ${money(toMinor(value, cur), cur)}` : '';
};

/* Set up the form from an expense, or from a new amount */
function formFor(s, e, amount = '') {
	const cur = s.group.currency;
	if (!e) {
		return { amount, title: '', category: 'Food', date: today(), paidBy: s.me.id, mode: 'even', picked: new Set(s.members.map(m => m.id)), exact: {} };
	}
	const ids = e.shares.map(x => x.member), even = splitEven(e.bucketAmount, s.members.map(m => m.id).filter(id => ids.includes(id)));
	const isEven = even.every(x => e.shares.find(y => y.member === x.member)?.amount === x.amount);
	return {
		id: e.id, amount: String(toMajor(e.amount, cur)), title: e.title, category: e.category, date: e.date, paidBy: e.paidBy,
		mode: isEven ? 'even' : 'exact', picked: new Set(ids),
		exact: Object.fromEntries(e.shares.map(x => [x.member, String(toMajor(x.amount, cur))])),
	};
}

const minor = (text, cur) => {
	const n = Number(String(text).trim());
	return String(text).trim() && Number.isFinite(n) && n >= 0 ? toMinor(n, cur) : 0;
};

function splitHtml() {
	const cur = state.group.currency, total = minor(f.amount, cur);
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
	const cur = state.group.currency, rest = minor(f.amount, cur) - state.members.reduce((sum, m) => sum + minor(f.exact[m.id], cur), 0);
	el.textContent = rest === 0 ? 'All shared out' : rest > 0 ? `${money(rest, cur)} left to share` : `${money(-rest, cur)} too much`;
	el.className = rest === 0 ? 'hint' : 'hint warn';
};
const redraw = () => {
	$('split').innerHTML = splitHtml();
	left();
};

function form(s, id, e) {
	const cur = s.group.currency;
	return `<section class="screen"><a class="back" href="#g/${esc(id)}">&lsaquo; ${e ? 'Cancel' : 'Expenses'}</a><h1>${e ? 'Edit expense' : 'New expense'}</h1>
		<form data-form="save" class="stack">
			<label>Amount (${esc(cur)})<input name="amount" data-on="amount" inputmode="decimal" value="${esc(f.amount)}" required></label>
			<label>Title<input name="title" data-on="title" maxlength="40" value="${esc(f.title)}" placeholder="Dinner" required autocomplete="off"></label>
			<fieldset><legend>Category</legend><div class="chips">${CATEGORIES.map(c => `<label class="chip"><input type="radio" name="category" data-on="category" value="${c}"${c === f.category ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div></fieldset>
			<label>Date<input type="date" name="date" data-on="date" value="${esc(f.date)}" required></label>
			<label>Paid by<select name="paidBy" data-on="paidBy">${s.members.map(m => `<option value="${esc(m.id)}"${m.id === f.paidBy ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
			<fieldset><legend>Split</legend>
				<div class="chips"><label class="chip"><input type="radio" name="mode" data-on="mode" value="even"${f.mode === 'even' ? ' checked' : ''}><span>Even</span></label>
				<label class="chip"><input type="radio" name="mode" data-on="mode" value="exact"${f.mode === 'exact' ? ' checked' : ''}><span>Exact amounts</span></label></div>
				<div id="split" class="stack">${splitHtml()}</div></fieldset>
			<button type="submit" class="big">Save</button>
			${e ? btn('delete', 'Delete expense', 'big danger') : ''}
		</form></section>`;
}

function view(s, id, e) {
	return `<section class="screen"><a class="back" href="#g/${esc(id)}">&lsaquo; Expenses</a><h1>${esc(e.title)}</h1>
		<div class="card"><p class="amount-sm">${money(e.amount, e.currency)}</p><p class="hint">${esc(e.category)} · ${when(e.date)} · ${esc(name(s, e.paidBy))} paid</p></div>
		<div class="list">${e.shares.map(x => `<div class="row"><b>${esc(name(s, x.member))}</b><span>${money(x.amount, e.bucket)}</span></div>`).join('')}</div>
		<p class="hint">Only ${esc(name(s, e.createdBy))} or an organiser can change this.</p></section>`;
}

/* Runs once the page is drawn */
export const after = ([, , sub]) => sub === 'add' && shown();

export async function draw([, id, sub, eid]) {
	state = await api(`g/${id}/state`);
	if (sub === 'add') {
		entry = '';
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
		entry = press(entry, k, digits(state.group.currency));
		shown();
	},
	next: () => {
		const value = evaluate(entry);
		if (!value || value <= 0) throw new Error('Enter an amount');
		const cur = state.group.currency;
		f = formFor(state, null, String(toMajor(toMinor(value, cur), cur)));
		go(`g/${gid()}/details`);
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
	amount: el => { f.amount = el.value; redraw(); },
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
		const cur = state.group.currency, amount = minor(f.amount, cur);
		const split = f.mode === 'even' ? { type: 'even', members: [...f.picked] } : { type: 'exact', shares: Object.fromEntries(state.members.map(m => [m.id, minor(f.exact[m.id], cur)])) };
		await api(`g/${gid()}/expenses/save`, { id: f.id, title: f.title, category: f.category, date: f.date, paidBy: f.paidBy, amount, split });
		f = null;
		go(`g/${gid()}`);
	},
};
