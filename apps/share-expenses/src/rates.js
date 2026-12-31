import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';

const KEEP = 5 * 60 * 1000;
/* Rates this copy of the server has fetched in the last few minutes, or is fetching now, so a second ask for the same pair doesn't go out again */
const kept = new Map();

async function fetchRate(from, to) {
	const fail = new Oops(502, "Couldn't get the rate");
	let data;
	try {
		const res = await fetch(`https://api.frankfurter.dev/v2/rate/${from}/${to}`, { signal: AbortSignal.timeout(5000) });
		if (!res.ok) throw fail;
		data = await res.json();
	} catch {
		throw fail;
	}
	const value = data?.rate;
	if (typeof value !== 'number' || !(value > 0)) throw fail;
	return { rate: value, date: typeof data.date === 'string' ? data.date : undefined };
}

/* Latest exchange rate from Frankfurter v2, which blends rates from many central banks. The date is the day that pair was last published, so it can differ by currency.
   A rate is kept for a few minutes. A failed lookup is not kept. */
export async function rate(from, to, now = Date.now()) {
	if (!CURRENCIES.includes(from) || !CURRENCIES.includes(to) || from === to) throw new Oops(400, 'Pick a currency');
	const key = `${from}/${to}`, hit = kept.get(key);
	if (hit && now - hit.at < KEEP) return hit.answer;
	const answer = fetchRate(from, to);
	kept.set(key, { at: now, answer });
	try {
		return await answer;
	} catch (err) {
		if (kept.get(key)?.answer === answer) kept.delete(key);
		throw err;
	}
}

export const forgetRates = () => kept.clear();
