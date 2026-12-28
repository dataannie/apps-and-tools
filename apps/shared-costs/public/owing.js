import { esc, btn } from './ui.js';
import { api } from './api.js';
import { show } from './app.js';
import { money } from './money.js';

let state = null;

const name = (s, id, mid = false) => (id === s.me.id ? (mid ? 'you' : 'You') : s.members.find(m => m.id === id)?.name ?? 'Someone');
const verb = (s, id) => (id === s.me.id ? 'pay' : 'pays');
const involved = (s, p) => s.me.organiser || s.me.id === p.from || s.me.id === p.to;

/* The Balances tab */
export function tab(s) {
	state = s;
	const owed = Object.entries(s.balances).flatMap(([cur, by]) => Object.entries(by).filter(([, n]) => n).map(([member, n]) => ({ member, cur, n })));
	return `<h2>To pay</h2>${s.payments.length ? `<div class="list">${s.payments.map((p, i) => `<div class="row">
		<span class="grow"><b>${esc(name(s, p.from))} ${verb(s, p.from)} ${esc(name(s, p.to, true))}</b></span><span class="amt">${money(p.amount, p.currency)}</span>
		${involved(s, p) ? btn('settle', 'Paid', 'small', i) : ''}</div>`).join('')}</div>
		<p class="hint">Pay outside the app, then tap Paid.</p>` : `<p class="hint">${s.expenses.length ? 'Everyone is square.' : 'Nothing to pay yet.'}</p>`}
		${owed.length ? `<h2>Balances</h2><div class="list">${owed.sort((a, b) => b.n - a.n).map(o => `<div class="row"><b>${esc(name(s, o.member))}</b>
			<span class="${o.n > 0 ? 'plus' : 'minus'}">${o.member === s.me.id ? (o.n > 0 ? 'are owed' : 'owe') : o.n > 0 ? 'is owed' : 'owes'} ${money(Math.abs(o.n), o.cur)}</span></div>`).join('')}</div>` : ''}
		${s.settled.length ? `<h2>Paid</h2><div class="list">${s.settled.map(p => `<div class="row"><span class="grow"><b>${esc(name(s, p.from))} ${esc(name(s, p.to))}</b>
			<small>${new Date(p.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</small></span><span class="amt">${money(p.amount, p.currency)}</span>
			${involved(s, p) ? btn('undo', 'Undo', 'small plain', p.id) : ''}</div>`).join('')}</div>` : ''}`;
}

const id = () => location.hash.split('/')[1];
const call = async (path, body) => {
	await api(`g/${id()}/${path}`, body);
	await show();
};

export const actions = {
	settle: i => call('payments/settle', state.payments[i]),
	undo: pid => call('payments/undo', { id: pid }),
};
