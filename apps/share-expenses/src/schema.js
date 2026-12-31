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
		// People are known by name across every group. A phone signs in once with the app code, and picks or adds a person.
		// Members of older groups are linked to a person with the same name. The old per-group sign-ins are gone.
		`CREATE TABLE people (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL
		)`,
		`CREATE UNIQUE INDEX people_name ON people (name COLLATE NOCASE)`,
		`ALTER TABLE members ADD COLUMN person_id TEXT REFERENCES people (id)`,
		`CREATE INDEX members_person ON members (person_id)`,
		`INSERT INTO people (id, name) SELECT lower(hex(randomblob(16))), name FROM members WHERE removed = 0 GROUP BY name COLLATE NOCASE`,
		`UPDATE members SET person_id = (SELECT id FROM people WHERE name = members.name COLLATE NOCASE)`,
		// token is a hash of what the phone keeps. person_id stays empty until a name is picked.
		`CREATE TABLE app_sign_ins (
			token TEXT PRIMARY KEY,
			person_id TEXT REFERENCES people (id) ON DELETE CASCADE,
			admin INTEGER NOT NULL DEFAULT 0
		)`,
		`DROP TABLE sign_ins`,
	],
	[
		// An organiser converts every balance in other currencies to one currency. The expenses stay as they are.
		// rates is a JSON object of the rate used for each currency. A line moves one person's balance: amount leaves currency, to_amount arrives in the conversion's currency.
		`CREATE TABLE conversions (
			id TEXT PRIMARY KEY,
			group_id TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
			currency TEXT NOT NULL,
			rates TEXT NOT NULL,
			created_by TEXT REFERENCES members (id),
			created_at INTEGER NOT NULL
		)`,
		`CREATE INDEX conversions_group ON conversions (group_id)`,
		`CREATE TABLE conversion_lines (
			conversion_id TEXT NOT NULL REFERENCES conversions (id) ON DELETE CASCADE,
			member_id TEXT NOT NULL REFERENCES members (id),
			currency TEXT NOT NULL,
			amount INTEGER NOT NULL,
			to_amount INTEGER NOT NULL,
			PRIMARY KEY (conversion_id, member_id, currency)
		)`,
	],	[
		// Indexes for the links to members, so finding what a member is part of, and clearing a group's done marks, don't read whole tables. Nothing is changed or removed.
		`CREATE INDEX IF NOT EXISTS members_group ON members (group_id)`,
		`CREATE INDEX IF NOT EXISTS expenses_paid_by ON expenses (paid_by)`,
		`CREATE INDEX IF NOT EXISTS expenses_created_by ON expenses (created_by)`,
		`CREATE INDEX IF NOT EXISTS shares_member ON shares (member_id)`,
		`CREATE INDEX IF NOT EXISTS settled_from ON settled (from_member)`,
		`CREATE INDEX IF NOT EXISTS settled_to ON settled (to_member)`,
		`CREATE INDEX IF NOT EXISTS conversion_lines_member ON conversion_lines (member_id)`,
		`CREATE INDEX IF NOT EXISTS conversions_created_by ON conversions (created_by)`,
	],
	[
		// An admin can hide a person: deleted_at says when. A person in no group can be erased for good instead, which frees the name.
		// An organiser can delete a group, which hides it for everyone. Only an admin can bring it back. Nothing is erased.
		`ALTER TABLE people ADD COLUMN deleted_at INTEGER`,
		`ALTER TABLE groups ADD COLUMN deleted_at INTEGER`,
		`ALTER TABLE groups ADD COLUMN deleted_by TEXT`,
		// Finding what refers to a person before erasing them
		`CREATE INDEX IF NOT EXISTS settled_created_by ON settled (created_by)`,
	],
	[
		// When someone last did something in the group (added, changed or deleted an expense, marked or undid a payment, converted or undid a conversion, or made the group), so the front page can list the newest first.
		// Kept on the group so the front page reads one column, and set in the same batch as the change itself. Older groups start from their latest expense, payment or conversion, and are empty if they have none.
		`ALTER TABLE groups ADD COLUMN active_at INTEGER`,
		`UPDATE groups SET active_at = (SELECT MAX(t) FROM (
			SELECT MAX(created_at) AS t FROM expenses WHERE group_id = groups.id
			UNION ALL SELECT MAX(created_at) FROM settled WHERE group_id = groups.id
			UNION ALL SELECT MAX(created_at) FROM conversions WHERE group_id = groups.id))`,
	],
	[
		// Each group's status, kept up to date as the group changes so the home page doesn't read every expense. Empty until it is first worked out.
		`ALTER TABLE groups ADD COLUMN status TEXT`,
	],
];

const version = async db => (await db.prepare('SELECT MAX(version) AS v FROM schema_versions').first()).v ?? 0;
const noTable = err => /no such table/i.test(String(err?.message ?? err));

/* Bring a database up to date. Safe to run from two requests at once: the version row goes in
   first, so the slower batch fails as a whole and the other one's result stands. */
export async function migrate(db, migrations = MIGRATIONS) {
	// An up-to-date database costs one trip. The version table is only made the first time.
	let current;
	try {
		current = await version(db);
	} catch (err) {
		if (!noTable(err)) throw err;
		await db.prepare('CREATE TABLE IF NOT EXISTS schema_versions (version INTEGER PRIMARY KEY)').run();
		current = await version(db);
	}
	for (let v = current + 1; v <= migrations.length; v++) {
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
