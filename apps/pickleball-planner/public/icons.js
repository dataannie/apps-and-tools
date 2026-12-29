import { app } from './state.js';

const PATHS = {
	pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
	map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
	book: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
	mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
	court: 'M4 4h16v16H4zM12 4v16M4 12h16',
	more: 'M12 5v14M5 12h14',
	last: 'm6 17 5-5-5-5M13 17l5-5-5-5',
	swap: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4',
	out: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 11h6',
	shuffle: 'M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22M18 2l4 4-4 4M2 6h1.9c1.5 0 2.9.9 3.6 2.2M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8M18 14l4 4-4 4',
	exit: 'M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3',
	start: 'M7 4v16l13-8z',
	pause: 'M8 5v14M16 5v14',
	reset: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
	time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
	score: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
};
export const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
/* A button's text, with an icon before it in full screen */
export const label = (name, text) => (app.full ? icon(name) + text : text);
