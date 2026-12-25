import { esc } from './ui.js';
import { app, dataFor, send } from './state.js';
import { title } from './host.js';
import { ranked, sortedBy } from './ranks.js';

/* The Stats tab. by is what the rankings go by, one is the player whose pairings show, and sort is each table's order. */
let by = 'adjusted', one = '';
const sort = { games: { key: 'games', down: true }, pairs: { key: 'partner', down: true } };

const BY = { adjusted: 'Adjusted', wins: 'Wins', points: 'Points' };
const COLUMNS = {
	games: { name: 'Player', games: 'Games', rests: 'Rests', partners: 'Partners', opponents: 'Opps' },
	pairs: { name: 'Player', partner: 'Partner', opponent: 'Opponent' },
};
const who = p => p.member ?? p.name;
const signed = (n, digits = 0) => {
	const text = Math.abs(n).toFixed(digits);
	return +text ? `<span class="${n > 0 ? 'up' : 'hot'}">${n > 0 ? '+' : '−'}${text}</span>` : text;
};
const option = (value, text, now) => `<option value="${esc(value)}" ${value === now ? 'selected' : ''}>${esc(text)}</option>`;
const none = '<p class="soft">No scores yet</p>';

function rankings(players) {
	const rows = ranked(players, by), ties = rows.some(p => p.tied);
	if (!rows.length) return none;
	const head = (id, text, name) => `<th scope="col" class="${by === id ? 'by' : ''}" aria-label="${name}">${text}</th>`;
	return `<div class="switch three" role="group" aria-label="Rank by">${Object.entries(BY).map(([id, name]) => `<button type="button" data-a="statsBy" data-i="${id}" class="${by === id ? 'on' : ''}" aria-pressed="${by === id}">${name}</button>`).join('')}</div>
		<table class="ranks"><thead><tr><th scope="col" aria-label="Place">#</th><th scope="col">Player</th>${head('wins', ties ? 'W–L–T' : 'W–L', ties ? 'Won, lost, tied' : 'Won, lost')}${head('points', '+/−', 'Points won minus points lost')}${head('adjusted', 'Adj', 'Adjusted')}</tr></thead>
		<tbody>${rows.map(p => `<tr><td><span class="place ${p.place === 1 ? 'first' : p.place < 4 ? 'top' : ''}">${p.place}</span></td><th scope="row">${esc(p.name)}</th>
			<td>${p.won}–${p.lost}${ties ? `–${p.tied}` : ''}</td><td>${signed(p.points)}</td><td>${signed(p.adjusted, 1)}</td></tr>`).join('')}</tbody></table>
		${by === 'adjusted' ? '<p class="hint">Points a player adds per game, whoever they play with</p>' : ''}`;
}

/* A table whose headings sort it */
function table(id, rows) {
	const { key, down } = sort[id], columns = Object.entries(COLUMNS[id]);
	return `<table><thead><tr>${columns.map(([col, text]) => `<th scope="col" ${key === col ? `aria-sort="${down ? 'descending' : 'ascending'}"` : ''}><button type="button" class="${key === col ? 'by' : ''}" data-a="statsSort" data-i="${id}:${col}">${text}${key === col ? `<span aria-hidden="true"> ${down ? '▾' : '▴'}</span>` : ''}</button></th>`).join('')}</tr></thead>
		<tbody>${sortedBy(rows, sort[id]).map(row => `<tr><th scope="row">${esc(row.name)}</th>${columns.slice(1).map(([col]) => `<td>${row[col]}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function pairs(players) {
	const p = players.find(x => who(x) === one) ?? players.find(x => x.member === app.S.me.id) ?? sortedBy(players, { key: 'name' })[0];
	const others = players.filter(x => x !== p).map(x => ({ name: x.name, partner: p.partners[x.id] ?? 0, opponent: p.opponents[x.id] ?? 0 }));
	return `<span class="arrow"><select id="stats-player" aria-label="Pairings for">${sortedBy(players, { key: 'name' }).map(x => option(who(x), x.name, who(p))).join('')}</select></span>${table('pairs', others)}`;
}

export function statsScreen() {
	const { sessions, rounds, scored, players } = app.S.stats, hosted = app.S.hosted.filter(h => h.rounds).reverse();
	if (!sessions) return '<div class="card"><h2>No stats yet</h2><p class="soft">Host a session to see them</p></div>';
	const played = players.map(p => p.games), tile = (n, text) => `<div><dt>${text}</dt><dd>${n}</dd></div>`;
	const count = o => Object.keys(o).length;
	return `<span class="arrow"><select id="stats-session" aria-label="Stats for">${option('', 'All sessions', app.statsFor)}${hosted.map(h => option(h.id, title(h), app.statsFor)).join('')}</select></span>
		<dl class="tiles">${app.statsFor ? '' : tile(sessions, 'Sessions')}${tile(players.length, 'Players')}${tile(rounds, 'Rounds')}${tile(scored, 'Scored games')}${app.statsFor ? tile(Math.max(...played) - Math.min(...played), 'Games spread') : ''}</dl>
		${players.length ? `<div class="card"><h2>Rankings</h2>${rankings(players)}</div>
		<div class="card"><h2>Games and rests</h2>${table('games', players.map(p => ({ ...p, partners: count(p.partners), opponents: count(p.opponents) })))}</div>
		<div class="card"><h2>Pairings</h2>${pairs(players)}</div>` : '<div class="card"><h2>No named players</h2><p class="soft">Pick a session to see its players</p></div>'}`;
}

export const actions = {
	statsBy: id => {
		by = id;
		app.render();
	},
	statsSort: at => {
		const [id, key] = at.split(':'), now = sort[id];
		sort[id] = { key, down: now.key === key ? !now.down : key !== 'name' };
		app.render();
	},
};

document.addEventListener('change', async e => {
	const { id, value } = e.target;
	if (id === 'stats-player') one = value;
	else if (id === 'stats-session') {
		const before = app.statsFor;
		app.statsFor = value;
		if (!(await send(dataFor('stats')))) app.statsFor = before;
	} else return;
	app.render();
	document.getElementById(id)?.focus({ preventScroll: true });
});
