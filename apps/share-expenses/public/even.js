/* Share an amount evenly. Any odd cents go one each to the first people in the list, so the shares always add up. */
export function splitEven(total, ids) {
	const base = Math.floor(total / ids.length), extra = total - base * ids.length;
	return ids.map((id, i) => ({ member: id, amount: base + (i < extra ? 1 : 0) }));
}
