import { expenseReads, shapeExpenses } from './expenses.js';
import { settledRead } from './settle.js';
import { conversionReads, shapeConversions } from './convert.js';

/* Everything a group has recorded, in one trip to the database. Reads of your own can ride along in the same trip, and come back as extra. */
export async function readBooks(db, groupId, reads = []) {
	const out = (await db.batch([...reads, ...expenseReads(db, groupId), settledRead(db, groupId), ...conversionReads(db, groupId)])).map(r => r.results);
	const [expenses, shares, settled, conversions, lines] = out.slice(reads.length);
	return { extra: out.slice(0, reads.length), expenses: shapeExpenses(expenses, shares), settled, conversions: shapeConversions(conversions, lines) };
}
