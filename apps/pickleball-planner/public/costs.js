import { isPast, today } from './dates.js';

/* Splitting the court cost, or charging each player the same price. Amounts are in cents, and shares of the
   court cost round up to the next 5 cents. A session with no cost has a rate of null. */
export const priced = s => s.rate !== null;
export const total = s => Math.round((s.perPlayer ? owers(s).length : s.courts * s.hours) * s.rate * 100);
/* RSVPs close after the RSVP-by date or, without one, when the session ends */
export const closed = s => (s.by ? today() > s.by : isPast(s));
/* Dropped out late, and still owes a share */
export const owes = p => p.released === '';
const owers = s => [...s.players, ...s.late.filter(owes)];

const split = (s, n) => (s.perPlayer ? Math.round(s.rate * 100) : n ? Math.ceil(total(s) / n / 5) * 5 : 0);
export const share = s => split(s, owers(s).length);
/* Until RSVPs close, the price with every spot taken, if there is a player limit */
export const quote = s => (s.finalised || closed(s) || s.limit === null ? share(s) : split(s, Math.max(s.limit, owers(s).length)));

/* Until RSVPs close, the price with the players so far. Nothing if nobody is in, or it's the same as the full price. */
export const current = s => (!s.finalised && !closed(s) && share(s) !== quote(s) ? share(s) : 0);

/* Everyone who pays, with how many shares they pay for. A guest's share goes to their host. */
export function payers(s) {
	const list = new Map();
	for (const { id, name } of owers(s)) list.set(id, { id, name, shares: (list.get(id)?.shares ?? 0) + 1, paid: s.paid.includes(id) });
	return [...list.values()].map(p => ({ ...p, amount: p.shares * share(s) }));
}
export const unpaid = s => payers(s).filter(p => !p.paid);
