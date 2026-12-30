import { Oops } from './http.js';
import { CURRENCIES } from '../public/money.js';

/* Latest exchange rate from Frankfurter v2, which blends rates from many central banks. The date is the day that pair was last published, so it can differ by currency. */
export async function rate(from, to) {
	if (!CURRENCIES.includes(from) || !CURRENCIES.includes(to) || from === to) throw new Oops(400, 'Pick a currency');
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
