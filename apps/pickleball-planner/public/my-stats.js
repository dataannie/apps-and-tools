import { btn, esc } from './ui.js';
import { app, dataFor, send } from './state.js';
import { title } from './host.js';
import { rate } from './ranks.js';
import { perPerson, scored, totals } from './results.js';
import { GAMES, option, record, result, section, signed, table, tile } from './stats-table.js';

/* The Stats tab's own side: the results of the person using the app. side is who the last table lists. */
let side = 'partners';

const SIDES = { partners: 'Partners', opponents: 'Opponents' };
const heading = ties => (ties ? 'W–L–T' : 'W–L');
const points = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;

function sessionsCard(list) {
	const ties = list.some(s => s.tied);
	return section('my-sessions', 'Sessions', `<table><thead><tr><th scope="col">Date</th><th scope="col" aria-label="Won, lost${ties ? ', tied' : ''}">${heading(ties)}</th><th scope="col" aria-label="Points won minus points lost">+/−</th></tr></thead>
		<tbody>${list.map(({ id, name, ...t }) => `<tr><th scope="row">${btn('myStats', esc(name), 'link', id)}</th><td>${t.games ? record(t, ties) : '–'}</td><td>${t.games ? signed(t.points) : '–'}</td></tr>`).join('')}</tbody></table>`, { open: true, look: 'roomy' });
}

const names = people => people.map(p => esc(p.name)).join(' &amp; ');
const RESULTS = { won: ['W', 'Won', 'first'], lost: ['L', 'Lost', 'lost'], tied: ['T', 'Tied', 'tied'] };
function gameRow(game) {
	const against = `Against ${names(game.opponents)}`, who = `<span class="grow">${game.partners.length ? `With ${names(game.partners)}<br><span class="hint">${against}</span>` : against}</span>`;
	if (!game.score) return `<li><span class="rank top" aria-hidden="true">–</span>${who}${result(null)}</li>`;
	const t = totals([game]), [letter, word, look] = RESULTS[Object.keys(RESULTS).find(k => t[k])];
	return `<li><span class="rank ${look}" role="img" aria-label="${word}">${letter}</span>${who}${result(game.score)}</li>`;
}

function peopleCard(games, one) {
	const rows = perPerson(games, side).filter(p => one || !p.unnamed), ties = rows.some(p => p.tied);
	const columns = { name: 'Player', games: 'Games', won: heading(ties), points: '+/−' }, cells = { won: p => record(p, ties), points: p => signed(p.points) };
	return section('my-people', 'Partners and opponents', `<div class="switch" role="group" aria-label="Show">${Object.entries(SIDES).map(([id, name]) => `<button type="button" data-a="statsSide" data-i="${id}" class="${side === id ? 'on' : ''}" aria-pressed="${side === id}">${name}</button>`).join('')}</div>
		${rows.length ? table('people', columns, rows, cells) : `<p class="soft">No ${side} yet</p>`}`, { look: 'roomy' });
}

/* Shows all sessions if this person didn't play in the one picked. It stays picked, so Everyone still opens on it. */
export function myStatsScreen() {
	const mine = [...app.S.stats.mine].reverse(), one = mine.find(s => s.id === app.statsFor);
	if (!mine.length) return '<div class="card"><h2>No stats yet</h2><p class="soft">Play in a hosted session to see them</p></div>';
	const name = s => title(app.S.hosted.find(h => h.id === s.id)), all = (one ? [one] : mine).flatMap(s => s.games), games = scored(all), t = totals(games);
	return `<span class="arrow"><select id="my-session" aria-label="Stats for">${option('', 'All sessions', one?.id ?? '')}${mine.map(s => option(s.id, name(s), one?.id)).join('')}</select></span>
		<dl class="tiles fit">${one ? '' : tile(mine.length, 'Sessions')}${tile(all.length, 'Games')}${tile(record(t), t.tied ? 'Won–lost–tied' : 'Won–lost')}${tile(t.games ? `${Math.round(100 * rate(t))}%` : '–', 'Win rate')}${tile(points(t.points), 'Points')}${one ? tile(one.rests, 'Rests') : ''}</dl>
		${one ? section('my-games', GAMES, all.length ? `<ul class="played">${all.map(gameRow).join('')}</ul>` : '<p class="soft">No games yet</p>', { open: true }) : sessionsCard(mine.map(s => ({ id: s.id, name: name(s), ...totals(scored(s.games)) })))}
		${games.length ? peopleCard(games, one) : ''}`;
}

export const actions = {
	/* Open one session's stats, from its page or from the list of sessions */
	myStats: async id => {
		const { tab, statsOf, statsFor } = app;
		Object.assign(app, { statsOf: 'mine', statsFor: id });
		if (tab !== 'stats' && !(await send(dataFor('stats')))) return Object.assign(app, { statsOf, statsFor });
		app.tab = 'stats';
		app.render();
		scrollTo(0, 0);
	},
	statsSide: id => {
		side = id;
		app.render();
	},
};

document.addEventListener('change', e => {
	if (e.target.id !== 'my-session') return;
	app.statsFor = e.target.value;
	app.render();
	document.getElementById('my-session').focus({ preventScroll: true });
});
