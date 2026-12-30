import { Oops } from './http.js';
import { newCode } from './groups.js';
import { needPerson } from './auth.js';
import { findOrAddPerson } from './people.js';
import { balances, payments } from '../public/balances.js';
import { splitEven } from '../public/even.js';
import { digits } from '../public/money.js';

/* Sample groups for the test version. Each visitor gets their own copy, with the visitor as the first member.
   Everything is dated before today, counted back from when the copy is made, so it always looks like people added it earlier. */

const DAY = 86400000;
const KEEP_DAYS = 7;
const OTHERS = ['Anthony', 'Janet', 'John', 'Sam'];

/* Roles: A is the visitor, B, C and D are the others. amount is in the smallest unit of its currency.
   home is what a converted expense counts as in the group's main currency (AUD). split is who shares it, as roles, or exact shares. */
const GROUPS = [
	{
		name: 'Japan trip', emoji: '🗾', currencies: ['JPY', 'USD'], people: 'ABCD', done: 'CD', expenses: [
			{ title: 'Flights', category: 'Transport', ago: 21, by: 'A', amount: 248000 },
			{ title: 'Hotel, 3 nights', category: 'Stay', ago: 20, by: 'B', amount: 126000 },
			{ title: 'Ramen', category: 'Food', ago: 19, by: 'C', amount: 6800, currency: 'JPY' },
			{ title: 'Sushi dinner', category: 'Food', ago: 18, by: 'D', amount: 18400, currency: 'JPY', home: 18768 },
			{ title: 'teamLab tickets', category: 'Activities', ago: 17, by: 'A', amount: 12000, currency: 'JPY', home: 12240, split: 'AC' },
			{ title: 'Souvenirs', category: 'Shopping', ago: 15, by: 'B', amount: 8000, currency: 'USD', exact: { A: 2500, B: 2000, C: 3500 } },
			{ title: 'Rail passes', category: 'Transport', ago: 14, by: 'A', amount: 24000 },
			{ title: 'SIM cards', category: 'Other', ago: 13, by: 'C', amount: 6000, split: 'ABD' },
		],
	},
	{
		name: 'Beach house', emoji: '🏖️', currencies: ['IDR'], people: 'ACD', done: 'ACD', paid: 1, expenses: [
			{ title: 'House rental', category: 'Stay', ago: 40, by: 'A', amount: 90000 },
			{ title: 'Groceries', category: 'Food', ago: 39, by: 'C', amount: 24350 },
			{ title: 'Boat hire', category: 'Activities', ago: 38, by: 'D', amount: 15000, split: 'AD' },
			{ title: 'Petrol', category: 'Transport', ago: 37, by: 'A', amount: 8620 },
			{ title: 'Scooter hire', category: 'Transport', ago: 36, by: 'C', amount: 350000, currency: 'IDR', home: 3700, split: 'AC' },
		],
	},
	{
		name: 'Ski weekend', emoji: '🎿', currencies: ['NZD'], people: 'ABC', done: 'ABC', paid: 'all', expenses: [
			{ title: 'Lift passes', category: 'Activities', ago: 70, by: 'B', amount: 45000 },
			{ title: 'Cabin', category: 'Stay', ago: 70, by: 'A', amount: 60000 },
			{ title: 'Gondola tickets', category: 'Activities', ago: 69, by: 'A', amount: 12000, currency: 'NZD' },
			{ title: 'Ski hire', category: 'Shopping', ago: 69, by: 'C', amount: 18000, exact: { A: 7000, B: 6000, C: 5000 } },
		],
	},
	{
		name: 'Old flat', emoji: '🏠', currencies: [], people: 'AD', done: 'AD', paid: 'all', archived: true, expenses: [
			{ title: 'Bond top-up', category: 'Stay', ago: 200, by: 'D', amount: 20000 },
			{ title: 'Internet', category: 'Other', ago: 190, by: 'A', amount: 8900 },
		],
	},
	{ name: 'Day out', emoji: '🚲', currencies: [], people: 'A', done: '', expenses: [] },
];

const dateOf = ago => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
/* Midday on that day, so the time added is always before now */
const addedAt = ago => Date.now() - ago * DAY + 3600000 * (2 + (ago % 5));

async function makeGroup(db, def, viewer, others) {
	const names = { A: viewer.name, B: others[0], C: others[1], D: others[2] };
	const id = crypto.randomUUID(), ids = {};
	for (const r of def.people) ids[r] = crypto.randomUUID();
	const main = 'AUD', currencies = JSON.stringify([main, ...def.currencies]);
	for (let tries = 0; ; tries++) {
		try {
			await db.prepare('INSERT INTO groups (id, name, code, currency, emoji, currencies, archived, demo_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
				.bind(id, def.name, newCode(), main, def.emoji, currencies, def.archived ? 1 : 0, Date.now()).run();
			break;
		} catch (err) {
			if (tries > 5) throw err;
		}
	}
	const people = { A: viewer.id };
	for (const r of def.people) people[r] ??= await findOrAddPerson(db, names[r]);
	await db.batch([...def.people].map((r, i) => db.prepare('INSERT INTO members (id, group_id, name, organiser, done, person_id) VALUES (?, ?, ?, ?, ?, ?)')
		.bind(ids[r], id, names[r], i === 0 ? 1 : 0, def.done.includes(r) ? 1 : 0, people[r])));

	const rows = [], list = [];
	for (const e of def.expenses) {
		const currency = e.currency ?? main, converted = e.home !== undefined;
		const bucket = converted || currency === main ? main : currency, bucketAmount = converted ? e.home : e.amount;
		const rate = converted ? e.home / 10 ** digits(main) / (e.amount / 10 ** digits(currency)) : null;
		const members = [...(e.split ?? def.people)].map(r => ids[r]);
		const shares = e.exact ? Object.entries(e.exact).map(([r, amount]) => ({ member: ids[r], amount })) : splitEven(bucketAmount, members);
		const eid = crypto.randomUUID();
		rows.push(
			db.prepare('INSERT INTO expenses (id, group_id, title, category, date, paid_by, created_by, amount, currency, bucket, bucket_amount, rate, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
				.bind(eid, id, e.title, e.category, dateOf(e.ago), ids[e.by], ids[e.by], e.amount, currency, bucket, bucketAmount, rate, addedAt(e.ago)),
			...shares.map(s => db.prepare('INSERT INTO shares (expense_id, member_id, amount) VALUES (?, ?, ?)').bind(eid, s.member, s.amount)),
		);
		list.push({ bucket, bucketAmount, paidBy: ids[e.by], shares });
	}
	for (let i = 0; i < rows.length; i += 40) await db.batch(rows.slice(i, i + 40));

	// Payments already made, a day or two after the last expense
	const owed = payments(balances(list)), made = def.paid === 'all' ? owed : owed.slice(0, def.paid ?? 0);
	const last = Math.min(...def.expenses.map(e => e.ago), 5);
	if (made.length) {
		await db.batch(made.map((p, i) => db.prepare('INSERT INTO settled (id, group_id, from_member, to_member, currency, amount, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
			.bind(crypto.randomUUID(), id, p.from, p.to, p.currency, p.amount, p.from, addedAt(Math.max(1, last - 1 - i)))));
	}
	// The newest thing that happened, as when a real group is used
	await db.prepare('UPDATE groups SET active_at = (SELECT MAX(t) FROM (SELECT MAX(created_at) AS t FROM expenses WHERE group_id = ?1 UNION ALL SELECT MAX(created_at) FROM settled WHERE group_id = ?1)) WHERE id = ?1').bind(id).run();
	return { id, name: def.name, emoji: def.emoji };
}

/* Make a fresh copy of the sample groups for one visitor, replacing their last copy, and remove copies that have been around for a week */
export async function startDemo(db, env, who) {
	if (env.APP_ENV !== 'test') throw new Oops(404, 'Not found');
	const viewer = needPerson(who), others = OTHERS.filter(o => o.toLowerCase() !== viewer.name.toLowerCase()), groups = [];
	await db.prepare('DELETE FROM groups WHERE demo_at IS NOT NULL AND (demo_at < ?1 OR id IN (SELECT group_id FROM members WHERE person_id = ?2))').bind(Date.now() - KEEP_DAYS * DAY, viewer.id).run();
	for (const def of GROUPS) groups.push(await makeGroup(db, def, viewer, others));
	return { groups };
}
