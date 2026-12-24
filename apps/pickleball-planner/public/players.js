/* Guests are called after their host, with a number if there are several */
export function called(p, s) {
	const own = [...s.players, ...s.pending, ...s.late].filter(q => q.guest && q.id === p.id);
	return !p.guest ? p.name : `${p.name}'s guest${own.length > 1 ? ` ${own.findIndex(q => q.rsvp === p.rsvp) + 1}` : ''}`;
}
/* The order people signed up in, with guests after their host */
export const ordered = list => {
	const hosts = list.filter(p => !p.guest), guests = list.filter(p => p.guest);
	return [...hosts.flatMap(p => [p, ...guests.filter(g => g.id === p.id)]), ...guests.filter(g => !hosts.some(p => p.id === g.id))];
};

/* PickleMix takes one name per line, so each player needs their own line */
export const playerLines = s => ordered(s.players).map(p => called(p, s)).join('\n');
