/* Who owes what. Amounts are whole smallest units, counted separately for each currency. */

/* How much each member is owed (positive) or owes (negative), in each currency.
   An expense credits whoever paid and charges everyone who shares it. A settled payment credits the payer and charges the person paid.
   A conversion line moves a person's balance from one currency to another. */
export function balances(expenses, settled = [], lines = []) {
	const out = {};
	const add = (cur, member, n) => {
		out[cur] ??= {};
		out[cur][member] = (out[cur][member] ?? 0) + n;
	};
	for (const e of expenses) {
		add(e.bucket, e.paidBy, e.bucketAmount);
		for (const s of e.shares) add(e.bucket, s.member, -s.amount);
	}
	for (const p of settled) {
		add(p.currency, p.from, p.amount);
		add(p.currency, p.to, -p.amount);
	}
	for (const l of lines) {
		add(l.currency, l.member, -l.amount);
		add(l.to, l.member, l.toAmount);
	}
	return out;
}

/* A short list of payments that clears every balance. Equal amounts are matched first, then the largest debt pays the largest credit. */
export function payments(all) {
	const list = [];
	for (const [currency, byMember] of Object.entries(all)) {
		const debts = [], credits = [];
		for (const [member, n] of Object.entries(byMember).sort(([a], [b]) => (a < b ? -1 : 1))) (n < 0 ? debts : credits).push({ member, n: Math.abs(n) });
		if (!debts.length || !credits.length) continue;
		const pay = (d, c, amount) => {
			list.push({ from: d.member, to: c.member, currency, amount });
			d.n -= amount;
			c.n -= amount;
		};
		for (const d of debts) {
			const c = credits.find(x => x.n === d.n && d.n > 0);
			if (c) pay(d, c, d.n);
		}
		for (;;) {
			const d = debts.filter(x => x.n > 0).sort((a, b) => b.n - a.n)[0], c = credits.filter(x => x.n > 0).sort((a, b) => b.n - a.n)[0];
			if (!d || !c) break;
			pay(d, c, Math.min(d.n, c.n));
		}
	}
	return list;
}
