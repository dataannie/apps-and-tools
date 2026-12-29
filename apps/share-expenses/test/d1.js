import { DatabaseSync } from 'node:sqlite';

/* An in-memory stand-in for a D1 database, with the calls the app uses */
export function fakeD1() {
	const sqlite = new DatabaseSync(':memory:');
	sqlite.exec('PRAGMA foreign_keys = ON');
	const statement = (sql, args = []) => ({
		bind: (...a) => statement(sql, a),
		first: async () => sqlite.prepare(sql).get(...args) ?? null,
		all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
		run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
		// Inside a batch, a read returns its rows like D1 does
		exec: () => (/^\s*(SELECT|WITH)\b/i.test(sql)
			? { results: sqlite.prepare(sql).all(...args), meta: {} }
			: { results: [], meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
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
