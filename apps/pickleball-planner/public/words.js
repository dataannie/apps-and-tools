export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const cents = c => '$' + (c / 100).toFixed(2);

/* Spots left, which is Infinity without a player limit */
export const left = s => (s.limit === null ? Infinity : s.limit - s.players.length);
export const turnout = s => (s.limit === null ? plural(s.players.length, 'player') : `${s.players.length} of ${plural(s.limit, 'player')}`);
const room = s => (left(s) === Infinity ? '' : left(s) > 0 ? `${plural(left(s), 'spot')} left` : left(s) < 0 ? `${-left(s)} over the limit` : 'Full');
export const spots = s => [room(s), s.pending.length ? `${s.pending.length} pending` : ''].filter(Boolean).join(', ');

/* The username a password manager saves a code under. Each type of code and each group has its own, so one never replaces another.
   The app's name is there because other apps share its address, and test links have their own so they can't replace a real code. */
export const savedAs = S => `pickleball-planner-${S.test ? 'test-' : ''}${S.admin ? 'super-admin' : (S.role === 'member' ? 'player' : 'organiser') + (S.in?.name ? ` (${S.in.name})` : '')}`;

/* A group's name, or what stands in for it */
export const called = g => g.name || 'No name yet';
/* Whether what is typed is the group's name. Capitals and extra spaces don't matter. */
export const isCalled = (g, typed) => typeof typed === 'string' && typed.trim().replace(/\s+/g, ' ').toLowerCase() === called(g).toLowerCase();
