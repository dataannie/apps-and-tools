import { Oops } from './http.js';

/* Share an amount evenly. Any odd cents go one each to the first people in the list, so the shares always add up. */
export function splitEven(total, ids) {
	const base = Math.floor(total / ids.length), extra = total - base * ids.length;
	return ids.map((id, i) => ({ member: id, amount: base + (i < extra ? 1 : 0) }));
}

/* Turn what the phone sends into shares that add up to the total. members is everyone in the group. */
export function shares(total, split, members) {
	const known = new Set(members);
	if (split?.type === 'even') {
		const ids = [...new Set(split.members)].filter(id => known.has(id));
		if (!ids.length || ids.length !== new Set(split.members).size) throw new Oops(400, 'Pick who shares it');
		return splitEven(total, members.filter(id => ids.includes(id)));
	}
	if (split?.type === 'exact' && split.shares && typeof split.shares === 'object') {
		const list = Object.entries(split.shares).map(([member, amount]) => ({ member, amount }));
		if (list.some(s => !known.has(s.member) || !Number.isSafeInteger(s.amount) || s.amount < 0)) throw new Oops(400, 'Check the amounts');
		const used = list.filter(s => s.amount > 0);
		if (!used.length || used.reduce((sum, s) => sum + s.amount, 0) !== total) throw new Oops(400, "The amounts don't add up to the total");
		return used;
	}
	throw new Oops(400, 'Pick how to split it');
}
