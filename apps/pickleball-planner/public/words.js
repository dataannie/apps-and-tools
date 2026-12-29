export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const cents = c => '$' + (c / 100).toFixed(2);

/* Spots left, which is Infinity without a player limit */
export const left = s => (s.limit === null ? Infinity : s.limit - s.players.length);
export const turnout = s => (s.limit === null ? plural(s.players.length, 'player') : `${s.players.length} of ${plural(s.limit, 'player')}`);
const room = s => (left(s) === Infinity ? '' : left(s) > 0 ? `${plural(left(s), 'spot')} left` : left(s) < 0 ? `${-left(s)} over the limit` : 'Full');
export const spots = s => [room(s), s.pending.length ? `${s.pending.length} pending` : ''].filter(Boolean).join(', ');
