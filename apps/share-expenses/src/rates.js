import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';

/* Today's exchange rate from the European Central Bank, through Frankfurter. It covers most, but not all, currencies. */
export async function rate(from, to) {
	if (!CURRENCIES.includes(from) || !CURRENCIES.includes(to) || from === to) throw new Oops(400, 'Pick a currency');
	const fail = new Oops(502, "Couldn't get the rate");
	let data;
	try {
		const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, { signal: AbortSignal.timeout(5000) });
		if (!res.ok) throw fail;
		data = await res.json();
	} catch {
		throw fail;
	}
	const value = data?.rates?.[to];
	if (typeof value !== 'number' || !(value > 0)) throw fail;
	return { rate: value, date: data.date };
}
