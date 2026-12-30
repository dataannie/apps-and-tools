import { balances, payments } from '../public/balances.js';
import { me } from './people.js';
import { statusOf } from './status.js';

const by = (rows, key) => {
	const m = new Map();
	for (const r of rows) (m.get(r[key]) ?? m.set(r[key], []).get(r[key])).push(r);
	return m;
};

/* The home page: who this is, and each of their groups with its status, newest activity first (groups with none last, by name). One trip to the database reads it all, and the phone gets
   only what the page shows. An admin sees every group. */
export async function home(db, who) {
	if (!who.person) return me(db, who);
	const only = col => (who.admin ? '1' : `${col} IN (SELECT group_id FROM members WHERE person_id = ?1 AND removed = 0)`);
	const read = sql => db.prepare(sql).bind(...(who.admin ? [] : [who.person.id]));
	const [groups, members, expenses, shares, settled, lines] = (await db.batch([
		read(`SELECT id, name, emoji, archived, deleted_at FROM groups WHERE ${only('id')}${who.admin ? '' : ' AND deleted_at IS NULL'} ORDER BY active_at IS NULL, active_at DESC, name COLLATE NOCASE, id`),
		read(`SELECT group_id AS g, done FROM members WHERE removed = 0 AND ${only('group_id')}`),
		read(`SELECT id, group_id AS g, paid_by AS paidBy, bucket, bucket_amount AS bucketAmount FROM expenses WHERE ${only('group_id')}`),
		read(`SELECT s.expense_id AS expense, s.member_id AS member, s.amount FROM shares s JOIN expenses e ON e.id = s.expense_id WHERE ${only('e.group_id')}`),
		read(`SELECT group_id AS g, from_member AS "from", to_member AS "to", currency, amount FROM settled WHERE ${only('group_id')}`),
		read(`SELECT c.group_id AS g, l.member_id AS member, l.currency, l.amount, l.to_amount AS toAmount, c.currency AS "to" FROM conversion_lines l JOIN conversions c ON c.id = l.conversion_id WHERE ${only('c.group_id')}`),
	])).map(r => r.results);
	const shareOf = by(shares, 'expense'), memberOf = by(members, 'g'), expenseOf = by(expenses, 'g'), settledOf = by(settled, 'g'), lineOf = by(lines, 'g');
	return {
		admin: who.admin,
		person: who.person,
		groups: groups.map(({ id, name, emoji, archived, deleted_at: gone }) => {
			const list = (expenseOf.get(id) ?? []).map(e => ({ ...e, shares: shareOf.get(e.id) ?? [] }));
			const owed = payments(balances(list, settledOf.get(id) ?? [], lineOf.get(id) ?? []));
			return { id, name, emoji, status: gone ? 'deleted' : statusOf({ archived: !!archived, expenses: list, members: (memberOf.get(id) ?? []).map(m => ({ done: !!m.done })), payments: owed }) };
		}),
	};
}
