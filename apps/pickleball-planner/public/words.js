export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const cents = c => '$' + (c / 100).toFixed(2);

export const left = s => s.limit - s.players.length;
export const spots = s => (left(s) > 0 ? `${plural(left(s), 'spot')} left` : left(s) < 0 ? `${-left(s)} over the limit` : 'Full') + (s.pending.length ? `, ${s.pending.length} pending` : '');
