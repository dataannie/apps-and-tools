import { esc } from './ui.js';
import { app, dataFor, organiser, send } from './state.js';
import { title } from './host.js';
import { ranked, sortedBy } from './ranks.js';
import { myStatsScreen } from './my-stats.js';
import { winner } from './scores.js';
import { GAMES, option, record, result, section, signed, table, tile } from './stats-table.js';

/* The Stats tab. by is what the rankings go by, and one is the player whose pairings show. */
let by = 'adjusted', one = '';

const OF = { mine: 'My stats', everyone: 'Everyone' };
const BY = { adjusted: 'Adjusted', wins: 'Wins', points: 'Points' };
const COLUMNS = {
	games: { name: 'Player', games: 'Games', rests: 'Rests', partners: 'Partners', opponents: 'Opps' },
	pairs: { name: 'Player', partner: 'Partner', opponent: 'Opponent' },
};
const who = p => p.member ?? p.name;
const none = '<p class="soft">No scores yet</p>';

/* The winners come first. Without any, the sides stay as drawn. */
function gameRow({ a, b, score }) {
	const won = score && winner({ score }), [first, second] = (won === 'b' ? [b, a] : [a, b]).map(side => side.map(esc).join(' &amp; '));
	return `<li><span class="grow">${won ? `<b>${first}</b>` : first}<br><span class="hint">${won ? 'Beat' : score ? 'Tied with' : 'Against'} ${second}</span></span>${result(won === 'b' ? [...score].reverse() : score)}</li>`;
}

function rankings(players) {
	const rows = ranked(players, by), ties = rows.some(p => p.tied);
	if (!rows.length) return none;
	const head = (id, text, name) => `<th scope="col" class="${by === id ? 'by' : ''}" aria-label="${name}">${text}</th>`;
	return `<div class="switch three" role="group" aria-label="Rank by">${Object.entries(BY).map(([id, name]) => `<button type="button" data-a="statsBy" data-i="${id}" class="${by === id ? 'on' : ''}" aria-pressed="${by === id}">${name}</button>`).join('')}</div>
		<div class="scroll"><table class="ranks"><thead><tr><th scope="col" aria-label="Place">#</th><th scope="col">Player</th>${head('wins', ties ? 'W–L–T' : 'W–L', ties ? 'Won, lost, tied' : 'Won, lost')}${head('points', '+/−', 'Points won minus points lost')}${head('adjusted', 'Adj', 'Adjusted')}</tr></thead>
		<tbody>${rows.map(p => `<tr><td><span class="rank ${p.place === 1 ? 'first' : p.place < 4 ? 'top' : ''}">${p.place}</span></td><th scope="row">${esc(p.name)}</th>
			<td>${record(p, ties)}</td><td>${signed(p.points)}</td><td>${signed(p.adjusted, 1)}</td></tr>`).join('')}</tbody></table></div>
		${by === 'adjusted' ? '<p class="hint">Points a player adds per game, whoever they play with</p>' : ''}`;
}

function pairs(players) {
	const p = players.find(x => who(x) === one) ?? players.find(x => x.member === app.S.me.id) ?? sortedBy(players, { key: 'name' })[0];
	const others = players.filter(x => x !== p).map(x => ({ name: x.name, partner: p.partners[x.id] ?? 0, opponent: p.opponents[x.id] ?? 0 }));
	return `<span class="arrow"><select id="stats-player" aria-label="Pairings for">${sortedBy(players, { key: 'name' }).map(x => option(who(x), x.name, who(p))).join('')}</select></span>${table('pairs', COLUMNS.pairs, others)}`;
}

function everyoneScreen() {
	const { sessions, rounds, games, scored, list, players } = app.S.stats, hosted = app.S.hosted.filter(h => h.rounds).reverse();
	if (!sessions) return '<div class="card"><h2>No stats yet</h2><p class="soft">Host a session to see them</p></div>';
	const played = players.map(p => p.games);
	const count = o => Object.keys(o).length;
	return `<span class="arrow"><select id="stats-session" aria-label="Stats for">${option('', 'All sessions', app.statsFor)}${hosted.map(h => option(h.id, title(h), app.statsFor)).join('')}</select></span>
		<dl class="tiles">${app.statsFor ? '' : tile(sessions, 'Sessions')}${tile(players.length, 'Players')}${tile(rounds, 'Rounds')}${tile(games, 'Games')}${tile(scored, 'Scored')}${app.statsFor ? tile(Math.max(...played) - Math.min(...played), 'Games spread') : ''}</dl>
		${app.statsFor && list.length ? section('games', GAMES, `<ul class="played">${list.map(gameRow).join('')}</ul>`, { open: true }) : ''}
		${players.length ? `${section('rankings', 'Rankings', rankings(players), { open: !app.statsFor })}
		${section('rests', 'Games and rests', table('games', COLUMNS.games, players.map(p => ({ ...p, partners: count(p.partners), opponents: count(p.opponents) }))))}
		${section('pairs', 'Pairings', pairs(players))}` : '<div class="card"><h2>No named players</h2><p class="soft">Pick a session to see its players</p></div>'}`;
}

/* Players only see their own */
export function statsScreen() {
	if (!organiser()) return myStatsScreen();
	const pick = Object.entries(OF).map(([id, name]) => `<button type="button" data-a="statsOf" data-i="${id}" class="${app.statsOf === id ? 'on' : ''}" aria-pressed="${app.statsOf === id}">${name}</button>`).join('');
	return `<div class="switch" role="group" aria-label="Whose stats">${pick}</div>${app.statsOf === 'mine' ? myStatsScreen() : everyoneScreen()}`;
}

export const actions = {
	statsOf: async id => {
		const { statsOf } = app;
		if (id === statsOf) return;
		app.statsOf = id;
		if (!(await send(dataFor('stats')))) {
			app.statsOf = statsOf;
			return;
		}
		app.render();
	},
	statsBy: id => {
		by = id;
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
