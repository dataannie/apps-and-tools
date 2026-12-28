/* Database tables. Each entry in MIGRATIONS runs once per database, in order.
   Add a new entry to change the tables. Never edit one that has been deployed. */
export const MIGRATIONS = [
	[
		`CREATE TABLE groups (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			code TEXT NOT NULL UNIQUE,
			currency TEXT NOT NULL
		)`,
		`CREATE TABLE members (
			id TEXT PRIMARY KEY,
			group_id TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
			name TEXT NOT NULL,
			organiser INTEGER NOT NULL DEFAULT 0,
			removed INTEGER NOT NULL DEFAULT 0
		)`,
		`CREATE UNIQUE INDEX members_name ON members (group_id, name COLLATE NOCASE) WHERE removed = 0`,
		// token is a hash of what the phone keeps
		`CREATE TABLE sign_ins (
			token TEXT PRIMARY KEY,
			member_id TEXT NOT NULL REFERENCES members (id) ON DELETE CASCADE
		)`,
		`CREATE TABLE code_tries (
			client TEXT PRIMARY KEY,
			wrong INTEGER NOT NULL,
			last_at INTEGER NOT NULL,
			wait_until INTEGER NOT NULL
		)`,
	],
	[
		// amount is in currency. bucket and bucket_amount are what the balances use: the same, or the home currency after converting.
		`CREATE TABLE expenses (
			id TEXT PRIMARY KEY,
			group_id TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
			title TEXT NOT NULL,
			category TEXT NOT NULL,
			date TEXT NOT NULL,
			paid_by TEXT NOT NULL REFERENCES members (id),
			created_by TEXT NOT NULL REFERENCES members (id),
			amount INTEGER NOT NULL,
			currency TEXT NOT NULL,
			bucket TEXT NOT NULL,
			bucket_amount INTEGER NOT NULL,
			created_at INTEGER NOT NULL
		)`,
		`CREATE INDEX expenses_group ON expenses (group_id)`,
		`CREATE TABLE shares (
			expense_id TEXT NOT NULL REFERENCES expenses (id) ON DELETE CASCADE,
			member_id TEXT NOT NULL REFERENCES members (id),
			amount INTEGER NOT NULL,
			PRIMARY KEY (expense_id, member_id)
		)`,
	],
	[
		// The home amount divided by the amount, for expenses that were converted
		`ALTER TABLE expenses ADD COLUMN rate REAL`,
	],
	[
		// A payment someone made outside the app and marked as settled
		`CREATE TABLE settled (
			id TEXT PRIMARY KEY,
			group_id TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
			from_member TEXT NOT NULL REFERENCES members (id),
			to_member TEXT NOT NULL REFERENCES members (id),
			currency TEXT NOT NULL,
			amount INTEGER NOT NULL,
			created_by TEXT NOT NULL REFERENCES members (id),
			created_at INTEGER NOT NULL
		)`,
		`CREATE INDEX settled_group ON settled (group_id)`,
	],
	[
		// The icon is one emoji. currencies is a JSON list of the ones members can use, with the main one first. Older groups have none, so they use the main one only.
		`ALTER TABLE groups ADD COLUMN emoji TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE groups ADD COLUMN currencies TEXT NOT NULL DEFAULT ''`,
	],
	[
		// Each member can mark that they have finished adding expenses. An organiser can archive a group, which makes it read-only.
		`ALTER TABLE members ADD COLUMN done INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE groups ADD COLUMN archived INTEGER NOT NULL DEFAULT 0`,
	],
	[
		// When a sample group was made, so old ones can be removed. Real groups leave it empty.
		`ALTER TABLE groups ADD COLUMN demo_at INTEGER`,
	],
	[
		// 1 when the expense has a receipt photo in storage
		`ALTER TABLE expenses ADD COLUMN receipt INTEGER NOT NULL DEFAULT 0`,
	],
];

const version = async db => (await db.prepare('SELECT MAX(version) AS v FROM schema_versions').first()).v ?? 0;

/* Bring a database up to date. Safe to run from two requests at once: the version row goes in
   first, so the slower batch fails as a whole and the other one's result stands. */
export async function migrate(db, migrations = MIGRATIONS) {
	await db.prepare('CREATE TABLE IF NOT EXISTS schema_versions (version INTEGER PRIMARY KEY)').run();
	for (let v = (await version(db)) + 1; v <= migrations.length; v++) {
		try {
			await db.batch([
				db.prepare('INSERT INTO schema_versions (version) VALUES (?)').bind(v),
				...migrations[v - 1].map(sql => db.prepare(sql)),
			]);
		} catch (err) {
			if ((await version(db)) < v) throw err;
		}
	}
	return version(db);
}
