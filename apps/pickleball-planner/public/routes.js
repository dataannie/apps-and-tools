/* The part of the address after #, which says which page is open. It never reaches the server.
   view is what a hosted session shows: '' for its rounds, 'players' or 'courts' for the host's other tabs, or 'full'.
   On the Stats tab it's 'everyone' for the group's stats. */
export function write({ tab = 'sessions', open = '', hosting = '', view = '' }) {
	if (hosting) return `#live-${hosting}${view && `/${view}`}`;
	if (tab !== 'sessions') return `#${tab}${view && `/${view}`}`;
	return open && `#session-${open}`;
}

/* The page an address is for, or null if it isn't for one */
export function read(hash) {
	const found = /^#(?:(stats(?:\/everyone)?|venues|group)|session-([\w-]+)|live-([\w-]+)(?:\/(players|courts|full))?)$/.exec(hash);
	if (!found) return null;
	const [, page = 'sessions', open = '', hosting = '', view] = found, [tab, whose = ''] = page.split('/');
	return { tab, open, hosting, view: view ?? whose };
}
