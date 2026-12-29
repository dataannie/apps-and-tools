/* Amounts are whole numbers of the currency's smallest unit (cents, or yen for JPY) */
export const CURRENCIES = ['AUD', 'USD', 'EUR', 'GBP', 'NZD', 'CAD', 'SGD', 'JPY', 'KRW', 'CNY', 'HKD', 'THB', 'IDR', 'VND', 'MYR', 'PHP', 'INR', 'FJD', 'CHF', 'AED', 'ZAR', 'MXN'];

const formats = {};
const format = cur => (formats[cur] ??= new Intl.NumberFormat('en-AU', { style: 'currency', currency: cur }));

/* How many digits follow the point: 2 for AUD, 0 for JPY */
export const digits = cur => format(cur).resolvedOptions().maximumFractionDigits;

/* Round half up on the decimal text, so 1.005 is 101 cents. Multiplying first gives 100.49999999999999. */
export const toMinor = (major, cur) => {
	const d = digits(cur), s = String(Math.abs(major)), n = s.includes('e') ? Math.round(Math.abs(major) * 10 ** d) : Math.round(Number(`${s}e${d}`));
	return major < 0 ? -n : n;
};
export const toMajor = (minor, cur) => minor / 10 ** digits(cur);

/* 1250 AUD cents is $12.50 */
export const money = (minor, cur) => format(cur).format(toMajor(minor, cur));

/* The sign for a currency: $ for AUD, US$ for USD, ¥ for JPY */
export const symbol = cur => format(cur).formatToParts(0).find(p => p.type === 'currency').value;
