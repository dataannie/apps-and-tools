/* The part of the address after #, which says which page is open. It never reaches the server.
   view is what a hosted session shows: '' for its rounds, 'players' or 'courts' for the host's other tabs, or 'full'. */
export function write({ tab = 'sessions', open = '', hosting = '', view = '' }) {
	if (hosting) return `#live-${hosting}${view && `/${view}`}`;
	if (open) return `#session-${open}`;
	return tab === 'sessions' ? '' : `#${tab}`;
}

/* The page an address is for, or null if it isn't for one */
export function read(hash) {
	const found = /^#(?:(stats|venues|group)|session-([\w-]+)|live-([\w-]+)(?:\/(players|courts|full))?)$/.exec(hash);
	if (!found) return null;
	const [, tab = 'sessions', open = '', hosting = '', view = ''] = found;
	return { tab, open, hosting, view };
}
