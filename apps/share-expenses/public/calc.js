/* The calculator on the amount screen. An entry is text like "12.5+30". */
const OPS = '+-×÷';
const MINUS = '−';

const isOp = c => OPS.includes(c);

/* Add a key to the entry. places is how many digits may follow the point. */
export function press(entry, key, places = 2) {
	if (key === MINUS) key = '-';
	if (key === 'back') return entry.slice(0, -1);
	const last = entry.at(-1) ?? '';
	if (isOp(key)) {
		if (!entry) return entry;
		return isOp(last) ? entry.slice(0, -1) + key : entry.endsWith('.') ? entry.slice(0, -1) + key : entry + key;
	}
	const number = entry.split(/[+\-×÷]/).at(-1);
	if (key === '.') {
		if (!places || number.includes('.')) return entry;
		return entry + (number ? '.' : '0.');
	}
	if (number.includes('.') && number.split('.')[1].length >= places) return entry;
	if (number === '0') return entry.slice(0, -1) + key;
	if (number.replace('.', '').length >= 10) return entry;
	return entry + key;
}

/* The value of an entry, or null if it isn't a sum yet (such as "5+"). × and ÷ go before + and −. */
export function evaluate(entry) {
	const text = entry.replace(/\.$/, '');
	if (!text || isOp(text.at(-1))) return null;
	const terms = text.split(/([+\-])/).map(t => t.trim());
	const value = product => product.split(/([×÷])/).reduce((acc, part, i, all) => {
		if (i === 0) return Number(part);
		if (isOp(part)) return acc;
		return all[i - 1] === '×' ? acc * Number(part) : acc / Number(part);
	}, 0);
	let sum = value(terms[0]);
	for (let i = 1; i < terms.length; i += 2) sum += terms[i] === '+' ? value(terms[i + 1]) : -value(terms[i + 1]);
	return Number.isFinite(sum) ? sum : null;
}
