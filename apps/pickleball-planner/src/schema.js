/* A check that stops a change to a table when bad is true for the new row */
const refuse = (name, change, bad, why) => `CREATE TRIGGER ${name} BEFORE ${change} WHEN ${bad} BEGIN SELECT RAISE(ABORT, '${why}'); END`;

/* Count a change to a group, so a page can tell whether it has the latest. group finds the group's id. old is true when the change
   shows in sessions from before today, which pages keep and only load again when this count goes up. */
const count = (name, change, group, old = '0', when = '') => `CREATE TRIGGER ${name}_count AFTER ${change} ${when && `WHEN ${when}`} BEGIN
	UPDATE play_groups SET version = version + 1, past_version = past_version + COALESCE(${old}, 0) WHERE id = ${group}; END`;
/* Brisbane's date, a few minutes early, in case the database's clock is a little behind the server's */
const before = start => `${start} < date('now', '+10 hours', '+5 minutes')`;
/* Count each change to a table whose rows belong to a session. row is NEW or OLD, and find is the session's id. */
const countIn = (table, find, changes = { INSERT: 'NEW', UPDATE: 'NEW', DELETE: 'OLD' }) => Object.entries(changes).map(([change, row]) => {
	const session = column => `(SELECT ${column} FROM sessions WHERE id = ${find(row)})`;
	return count(`${table}_${change.toLowerCase()}`, `${change} ON ${table}`, session('group_id'), session(before('starts_at')));
});

/* Database tables. Each entry in MIGRATIONS runs once per database, in order.
   Add a new entry to change the tables. Never edit one that has been deployed. */
export const MIGRATIONS = [
	[
		`CREATE TABLE members (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			organiser INTEGER NOT NULL DEFAULT 0,
			removed INTEGER NOT NULL DEFAULT 0
		)`,
		`CREATE UNIQUE INDEX members_name ON members (name COLLATE NOCASE) WHERE removed = 0`,
		`CREATE TABLE venues (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			address TEXT NOT NULL,
			rate_cents INTEGER NOT NULL,
			notice_hours REAL NOT NULL,
			archived INTEGER NOT NULL DEFAULT 0
		)`,
		// starts_at and rsvp_by are Brisbane time, such as 2027-01-02T09:00 and 2026-12-31
		`CREATE TABLE sessions (
			id TEXT PRIMARY KEY,
			status TEXT NOT NULL CHECK (status IN ('vote', 'on', 'cancelled')),
			venue_id TEXT REFERENCES venues (id),
			starts_at TEXT,
			hours REAL,
			courts INTEGER,
			player_limit INTEGER,
			rate_cents INTEGER,
			notice_hours REAL,
			rsvp_by TEXT,
			finalised INTEGER NOT NULL DEFAULT 0,
			cancel_reason TEXT NOT NULL DEFAULT ''
		)`,
		`CREATE TABLE time_options (
			id TEXT PRIMARY KEY,
			session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
			starts_at TEXT NOT NULL
		)`,
		`CREATE INDEX time_options_session ON time_options (session_id)`,
		// seq keeps the order people voted in
		`CREATE TABLE votes (
			seq INTEGER PRIMARY KEY AUTOINCREMENT,
			option_id TEXT NOT NULL REFERENCES time_options (id) ON DELETE CASCADE,
			member_id TEXT NOT NULL REFERENCES members (id),
			answer TEXT NOT NULL CHECK (answer IN ('yes', 'no')),
			UNIQUE (option_id, member_id)
		)`,
		// seq keeps the order people joined in. A guest's member_id is their host.
		`CREATE TABLE rsvps (
			seq INTEGER PRIMARY KEY AUTOINCREMENT,
			id TEXT NOT NULL UNIQUE,
			session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
			member_id TEXT NOT NULL REFERENCES members (id),
			guest INTEGER NOT NULL DEFAULT 0,
			status TEXT NOT NULL CHECK (status IN ('in', 'pending', 'out')),
			late INTEGER NOT NULL DEFAULT 0,
			released TEXT NOT NULL DEFAULT '' CHECK (released IN ('', 'filled', 'court', 'waived')),
			paid INTEGER NOT NULL DEFAULT 0
		)`,
		`CREATE UNIQUE INDEX rsvps_member ON rsvps (session_id, member_id) WHERE guest = 0`,
		`CREATE INDEX rsvps_session ON rsvps (session_id)`,
		`CREATE TABLE changes (
			seq INTEGER PRIMARY KEY AUTOINCREMENT,
			session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
			description TEXT NOT NULL
		)`,
		`CREATE INDEX changes_session ON changes (session_id)`,
	],
	[
		`CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
		// role is the code that was used. token is a hash, so a copy of the table can't sign anyone in.
		`CREATE TABLE sign_ins (
			token TEXT PRIMARY KEY,
			role TEXT NOT NULL CHECK (role IN ('member', 'organiser')),
			member_id TEXT REFERENCES members (id)
		)`,
		// Wrong codes from one connection, kept for a day
		`CREATE TABLE code_tries (
			client TEXT PRIMARY KEY,
			wrong INTEGER NOT NULL,
			last_at INTEGER NOT NULL,
			wait_until INTEGER NOT NULL
		)`,
	],
	[
		// Requests to Google Places each day
		`CREATE TABLE place_searches (day TEXT PRIMARY KEY, used INTEGER NOT NULL)`,
	],
	[
		// A session being run on the courts. state is the whole of it as JSON (public/rounds.js), and version goes up
		// with each change. device is the only phone that can save. An ad hoc one has no session_id.
		`CREATE TABLE hosted (
			id TEXT PRIMARY KEY,
			session_id TEXT UNIQUE REFERENCES sessions (id) ON DELETE CASCADE,
			starts_at TEXT NOT NULL,
			host_id TEXT NOT NULL REFERENCES members (id),
			device TEXT NOT NULL,
			version INTEGER NOT NULL DEFAULT 1,
			rounds INTEGER NOT NULL DEFAULT 0,
			state TEXT NOT NULL
		)`,
		// The skill level an organiser last gave a member, from 1 to 3
		`ALTER TABLE members ADD COLUMN level INTEGER`,
	],
	[
		// Scores that players sent, until the hosting phone has them. game is its place in the round, from 0,
		// and result is { a, b, score } as JSON.
		`CREATE TABLE hosted_scores (
			id TEXT PRIMARY KEY,
			hosted_id TEXT NOT NULL REFERENCES hosted (id) ON DELETE CASCADE,
			round INTEGER NOT NULL,
			court TEXT NOT NULL,
			game INTEGER NOT NULL,
			result TEXT NOT NULL,
			UNIQUE (hosted_id, round, court, game)
		)`,
	],
	[
		// A game can have several, since players can change a score. result also has was, the game before the change.
		'DROP TABLE hosted_scores',
		`CREATE TABLE hosted_scores (
			id TEXT PRIMARY KEY,
			hosted_id TEXT NOT NULL REFERENCES hosted (id) ON DELETE CASCADE,
			round INTEGER NOT NULL,
			court TEXT NOT NULL,
			game INTEGER NOT NULL,
			result TEXT NOT NULL
		)`,
	],
	[
		// Where an organiser last ranked a member. The lowest is the strongest, and only the order matters.
		`ALTER TABLE members ADD COLUMN rank REAL`,
	],
	[
		// 1 when rate_cents is the price for each player, not for each court hour
		`ALTER TABLE sessions ADD COLUMN per_player INTEGER NOT NULL DEFAULT 0`,
	],
	[
		// The groups that use the app. Everything from before there were several is in the one called first.
		`CREATE TABLE play_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL)`,
		`INSERT INTO play_groups (id, name) VALUES ('first', '')`,
		// key is the code as it's compared, so no two groups can have the same one
		`CREATE TABLE group_codes (
			key TEXT PRIMARY KEY,
			group_id TEXT NOT NULL REFERENCES play_groups (id),
			role TEXT NOT NULL CHECK (role IN ('member', 'organiser')),
			code TEXT NOT NULL,
			UNIQUE (group_id, role)
		)`,
		...['members', 'venues', 'sessions', 'hosted', 'sign_ins'].map(table => `ALTER TABLE ${table} ADD COLUMN group_id TEXT NOT NULL DEFAULT 'first'`),
		'CREATE INDEX venues_group ON venues (group_id)',
		'CREATE INDEX sessions_group ON sessions (group_id)',
		'CREATE INDEX hosted_group ON hosted (group_id)',
		'DROP INDEX members_name',
		`CREATE UNIQUE INDEX members_name ON members (group_id, name COLLATE NOCASE) WHERE removed = 0`,
		// A hash of the super admin code, for a sign-in that used it. Its group_id is the group that is open, or blank.
		'ALTER TABLE sign_ins ADD COLUMN admin TEXT',
		// The name a super admin picked in each group
		`CREATE TABLE admin_names (
			token TEXT NOT NULL,
			group_id TEXT NOT NULL,
			member_id TEXT NOT NULL REFERENCES members (id),
			PRIMARY KEY (token, group_id)
		)`,
	],
	['CREATE INDEX hosted_scores_hosted ON hosted_scores (hosted_id)'],
	[
		// Checks on new and changed rows. Rebuilding a table to add them would delete the rows linked to it.
		...['members', 'venues', 'sessions', 'hosted'].map(table => refuse(`${table}_group`, `INSERT ON ${table}`,
			'NOT EXISTS (SELECT 1 FROM play_groups WHERE id = NEW.group_id)', 'no such group')),
		...['INSERT', 'UPDATE OF venue_id'].map((when, i) => refuse(`sessions_venue_${i}`, `${when} ON sessions`,
			'(SELECT group_id FROM venues WHERE id = NEW.venue_id) <> NEW.group_id', 'venue is in another group')),
		...['INSERT', 'UPDATE OF status, venue_id, starts_at, hours, courts'].map((when, i) => refuse(`sessions_details_${i}`, `${when} ON sessions`,
			"NEW.status <> 'vote' AND (NEW.venue_id IS NULL OR NEW.starts_at IS NULL OR NEW.hours IS NULL OR NEW.courts IS NULL)", 'session needs a venue, time, hours and courts')),
		refuse('rsvps_group', 'INSERT ON rsvps',
			'(SELECT group_id FROM members WHERE id = NEW.member_id) <> (SELECT group_id FROM sessions WHERE id = NEW.session_id)', 'player is in another group'),
		refuse('votes_group', 'INSERT ON votes',
			'(SELECT group_id FROM members WHERE id = NEW.member_id) <> (SELECT s.group_id FROM time_options o JOIN sessions s ON s.id = o.session_id WHERE o.id = NEW.option_id)', 'player is in another group'),
		refuse('hosted_session', 'INSERT ON hosted',
			'(SELECT group_id FROM sessions WHERE id = NEW.session_id) <> NEW.group_id', 'session is in another group'),
		...['INSERT', 'UPDATE OF host_id'].map((when, i) => refuse(`hosted_host_${i}`, `${when} ON hosted`,
			'(SELECT group_id FROM members WHERE id = NEW.host_id) <> NEW.group_id', 'host is in another group')),
	],
	[
		// Each time in a vote has its own venue, or none if it isn't decided. A vote's venue_id in sessions is no longer used.
		'ALTER TABLE time_options ADD COLUMN venue_id TEXT REFERENCES venues (id)',
		'UPDATE time_options SET venue_id = (SELECT venue_id FROM sessions WHERE id = time_options.session_id)',
		...['INSERT', 'UPDATE OF venue_id'].map((when, i) => refuse(`time_options_venue_${i}`, `${when} ON time_options`,
			'(SELECT group_id FROM venues WHERE id = NEW.venue_id) <> (SELECT group_id FROM sessions WHERE id = NEW.session_id)', 'venue is in another group')),
	],
	[
		// What an organiser keeps about a venue. booking is a website or an email address. Each is blank until it's filled in.
		...['booking', 'racquets', 'notes'].map(name => `ALTER TABLE venues ADD COLUMN ${name} TEXT NOT NULL DEFAULT ''`),
	],
	[
		// 1 while a group is archived. Its codes and sign-ins are kept but don't work until it's restored.
		'ALTER TABLE play_groups ADD COLUMN archived INTEGER NOT NULL DEFAULT 0',
	],
	[
		// The super admin only manages groups, so their sign-in no longer has a group open or a name picked in one
		'DROP TABLE admin_names',
		"UPDATE sign_ins SET group_id = '', member_id = NULL WHERE admin IS NOT NULL",
	],
	[
		// version goes up with each change a page would show, and past_version when it's to a session from before today
		'ALTER TABLE play_groups ADD COLUMN version INTEGER NOT NULL DEFAULT 1',
		'ALTER TABLE play_groups ADD COLUMN past_version INTEGER NOT NULL DEFAULT 1',
		// So the latest sessions, and the open votes, are found without reading the rest
		'DROP INDEX sessions_group',
		'CREATE INDEX sessions_group ON sessions (group_id, status, starts_at)',
		'DROP INDEX hosted_group',
		'CREATE INDEX hosted_group ON hosted (group_id, starts_at)',
		count('play_groups_name', 'UPDATE OF name ON play_groups', 'NEW.id'),
		count('members_insert', 'INSERT ON members', 'NEW.group_id'),
		// Hosting saves every player's level and rank each time, so only count one that changed
		count('members_update', 'UPDATE ON members', 'NEW.group_id', 'OLD.name <> NEW.name',
			'(OLD.name, OLD.organiser, OLD.removed, OLD.level, OLD.rank) IS NOT (NEW.name, NEW.organiser, NEW.removed, NEW.level, NEW.rank)'),
		count('venues_insert', 'INSERT ON venues', 'NEW.group_id'),
		count('venues_update', 'UPDATE ON venues', 'NEW.group_id', '(OLD.name <> NEW.name OR OLD.address <> NEW.address)'),
		...['sessions', 'hosted'].flatMap(table => [
			count(`${table}_insert`, `INSERT ON ${table}`, 'NEW.group_id', before('NEW.starts_at')),
			// Locking in a vote gives it its first time
			count(`${table}_update`, `UPDATE ON ${table}`, 'NEW.group_id', `(COALESCE(${before('OLD.starts_at')}, 0) OR COALESCE(${before('NEW.starts_at')}, 0))`,
				// A player's score only changes its version, until the hosting phone takes it in
				table === 'hosted' ? '(OLD.state, OLD.host_id, OLD.starts_at) IS NOT (NEW.state, NEW.host_id, NEW.starts_at)' : ''),
			count(`${table}_delete`, `DELETE ON ${table}`, 'OLD.group_id', before('OLD.starts_at')),
		]),
		...countIn('rsvps', row => `${row}.session_id`),
		...countIn('changes', row => `${row}.session_id`, { INSERT: 'NEW' }),
		...countIn('time_options', row => `${row}.session_id`),
		...countIn('votes', row => `(SELECT session_id FROM time_options WHERE id = ${row}.option_id)`),
	],
];

const version = async db => (await db.prepare('SELECT MAX(version) AS v FROM schema_versions').first()).v ?? 0;

/* Bring a database up to date. Safe to run from two requests at once: the version row goes in
   first, so the slower batch fails as a whole and the other one's result stands. */
export async function migrate(db, migrations = MIGRATIONS) {
	// Nearly always the database is up to date, and this is the only trip to it. A new one has no versions table yet.
	const at = await version(db).catch(() => 0);
	if (at >= migrations.length) return at;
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
