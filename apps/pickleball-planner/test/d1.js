import { DatabaseSync } from 'node:sqlite';

/* An in-memory stand-in for a D1 database, with the calls the app uses */
export function fakeD1() {
	const sqlite = new DatabaseSync(':memory:');
	sqlite.exec('PRAGMA foreign_keys = ON');
	// D1 counts the rows that triggers change too
	const changed = () => sqlite.prepare('SELECT total_changes() AS n').get().n;
	const change = (sql, args) => {
		const before = changed();
		sqlite.prepare(sql).run(...args);
		return { changes: changed() - before };
	};
	const statement = (sql, args = []) => ({
		bind: (...a) => statement(sql, a),
		first: async () => sqlite.prepare(sql).get(...args) ?? null,
		all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
		run: async () => ({ meta: change(sql, args) }),
		exec: () => (/^\s*SELECT/i.test(sql) ? { results: sqlite.prepare(sql).all(...args), meta: { changes: 0 } }
			: { results: [], meta: change(sql, args) }),
	});
	return {
		prepare: sql => statement(sql),
		async batch(list) {
			sqlite.exec('BEGIN');
			try {
				const out = list.map(s => s.exec());
				sqlite.exec('COMMIT');
				return out;
			} catch (err) {
				sqlite.exec('ROLLBACK');
				throw err;
			}
		},
	};
}
