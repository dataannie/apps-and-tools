import { $, btn, esc, toast } from './ui.js';
import { app } from './state.js';
import { openForm, removeButton, secondTap } from './form.js';
import { commit, mine, shown } from './host-store.js';
import { bench, blocked, clearRounds, courtName, current, deleteRound, endSession, listed, locked, newRound, pairings, player, playing, redrawRound, resumeSession, scored, shortNames, showRound, sitOut, swap, switchPartners } from './rounds.js';
import { pairKey } from './draw.js';
import { MOST_GAMES, winner } from './scores.js';
import { timerRow } from './host-timer.js';
import { icon, label } from './icons.js';

/* The Rounds tab, and what players see. mode is what tapping a name does: '', 'swap' or 'out'. picked is the first of two to swap. */
let mode = '', picked = '', find = '';
/* Which game each court shows, by round and court. The latest shows until another is picked. */
let games = {};

export const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const tapping = () => mode;
export const isPicked = id => picked === id;
const isLast = s => current(s) === s.rounds.length - 1;
const stop = () => { mode = picked = ''; };

const team = (ids, names) => ids.map(id => esc(names.get(id) ?? '?')).join(' &amp; ');
export const me = s => s.players.find(p => !p.gone && p.member === app.S.me.id)?.id;

/* The game a court is showing: its players on each side, the winner, and the score if there is one */
export function showing(m, round) {
	const count = m.games.length, i = Math.min(games[`${round}:${m.court}`] ?? count - 1, count - 1), game = m.games[i];
	return { i, count, a: game?.a ?? m.a, b: game?.b ?? m.b, won: game ? winner(game) : '', score: game?.score };
}

/* One round's courts. edit is for the host, and gives each court its buttons. own is for a player, who can add and change scores for their games.
   number is the round's index. */
function courts(s, round, number, { edit = false, tap = '', only = '', own = false } = {}) {
	const names = shortNames(s), mineId = me(s), order = new Map(s.courts.map((c, i) => [c.id, i]));
	const person = id => `<button type="button" class="name ${isPicked(id) ? 'on' : ''} ${player(s, id)?.out ? 'away' : ''}" data-a="hostTap" data-i="${esc(id)}" aria-pressed="${isPicked(id)}">${esc(names.get(id) ?? '?')}</button>`;
	const side = (ids, won) => `<span class="side ${won ? 'won' : ''}">${tap ? ids.map(person).join('') : team(ids, names)}</span>`;
	return round.matches.filter(m => !only || playing(m).includes(only)).sort((x, y) => order.get(x.court) - order.get(y.court)).map(m => {
		const court = s.courts.find(c => c.id === m.court) ?? { number: '?' }, { i, count, a, b, won, score } = showing(m, number), key = `${number}:${m.court}`, called = esc(courtName(court)), mineToo = own && playing(m).includes(mineId), myKey = game => `${number}:${game}:${m.court}`;
		const points = score && `<span class="${won === 'a' ? 'won' : ''}">${+score[0]}</span><span class="${won === 'b' ? 'won' : ''}">${+score[1]}</span>`;
		const result = points ? (edit || mineToo ? `<button type="button" class="points" data-a="${edit ? 'hostScore' : 'myScore'}" data-i="${esc(edit ? key : myKey(i))}" aria-label="${called}: ${+score[0]} to ${+score[1]}. Change the score">${points}</button>` : `<span class="points">${points}</span>`)
			: edit ? btn('hostScore', 'Score', '', key, `Score ${called}`) : mineToo ? btn('myScore', 'Score', '', myKey(0), `Score ${called}`) : '';
		const another = mineToo && count && count < MOST_GAMES ? btn('myScore', `Add game ${count + 1}`, 'link', myKey(count)) : '';
		const change = edit && !s.ended && !count && m.a.length === 2 && number === s.rounds.length - 1 ? btn('hostSwitch', icon('shuffle'), 'plain', key, `Switch partners on ${called}`) : '';
		return `<div class="court ${playing(m).includes(mineId) ? 'mine' : ''}"><span class="number-of ${court.name ? 'named' : ''}"><span class="sr">Court </span>${esc(court.name || court.number)}</span>
			<div class="sides">${side(a, won === 'a')}<span class="sr">against</span>${side(b, won === 'b')}${count > 1 ? btn('hostGame', `Game ${i + 1} of ${count} &rsaquo;`, 'link', key, `Game ${i + 1} of ${count}. Show the next one`) : ''}${another}</div>
			${tap ? '' : `<div class="does">${change}${result}</div>`}</div>`;
	}).join('');
}
const off = (s, ids, tap) => {
	const names = shortNames(s);
	return ids.length ? `<div class="rest ${ids.includes(me(s)) ? 'mine' : ''}"><b>Resting</b> ${tap ? ids.map(id => `<button type="button" class="name ${isPicked(id) ? 'on' : ''} ${player(s, id)?.out ? 'away' : ''}" data-a="hostTap" data-i="${esc(id)}" aria-pressed="${isPicked(id)}">${esc(names.get(id))}</button>`).join('') : ids.map(id => esc(names.get(id) ?? '?')).join(', ')}</div>` : '';
};
/* Everyone off court. While choosing who sits out, that includes the people already sitting out. */
export const offCourt = (s, index, tap) => [...bench(s, index), ...(tap === 'out' ? listed(s).filter(p => p.out && !bench(s, index).includes(p.id) && !s.rounds[index].matches.some(m => playing(m).includes(p.id))).map(p => p.id) : [])];

/* only is the one player to show courts for */
const roundCard = (s, index, title, how = {}, extra = '') => `<div class="card list ${how.now ? 'now' : ''}"><div class="ends head"><h2>${title}</h2>${extra}</div>
	${courts(s, s.rounds[index], index, how) || '<p class="soft head">No courts</p>'}${how.only ? '' : off(s, how.tap ? offCourt(s, index, how.tap) : bench(s, index), how.tap)}</div>`;

/* A round's heading, going by the round the host has on */
const heading = (s, index) => `${s.ended ? '' : { 0: 'Current: ', 1: 'Previous: ' }[current(s) - index] ?? ''}Round ${index + 1}`;

const endedNote = '<p class="note"><b>Session has ended</b></p>';

/* ---------- the host ---------- */
export const tools = s => {
	const tool = (id, name, text, on) => `<button type="button" data-a="${id}" class="${on ? 'on' : ''}" aria-pressed="${!!on}">${label(name, on ? 'Done' : text)}</button>`;
	return tool('hostSwap', 'swap', 'Swap', mode === 'swap') + tool('hostOut', 'out', 'Sit out', mode === 'out')
		+ (isLast(s) ? btn('hostRedraw', label('shuffle', armed ? 'Sure?' : 'Shuffle all'), armed ? 'armed' : '', '', armed ? 'Tap again to draw this round again' : 'Shuffle all courts') : '');
};
export const hint = () => (mode === 'swap' ? 'Tap two players' : mode === 'out' ? 'Tap who sits out next round' : '');
export const nextButton = s => (isLast(s) ? btn('hostNew', label('more', 'New round'), 'go') : btn('hostLatest', label('last', `Go to round ${s.rounds.length}`), 'go'));
export const turn = s => [btn('hostTurn', '&lsaquo;', '', -1, 'Previous round').replace('<button', current(s) > 0 ? '<button' : '<button disabled'),
	btn('hostTurn', '&rsaquo;', '', 1, 'Next round').replace('<button', isLast(s) ? '<button disabled' : '<button')];

export function hostRounds(s, info) {
	const end = `${s.ended ? btn('hostResume', 'Resume session') : s.rounds.length ? btn('hostEnd', 'End session') : ''}${btn('hostClone', 'Clone session')}${s.rounds.length ? btn('hostClear', 'Clear all rounds', 'hot') : ''}${btn('hostDelete', info?.session ? 'Stop hosting' : 'Delete session', 'hot')}`;
	if (s.ended) return `${endedNote}${history(s)}${end}`;
	if (!s.rounds.length) {
		const why = blocked(s);
		return `<div class="card"><h2>${listed(s).filter(p => !p.out).length} players, ${s.courts.filter(c => !c.off).length} courts</h2>${why ? `<p class="soft">${why}</p>` : ''}${btn('hostNew', 'Draw round 1', 'go')}</div>${end}`;
	}
	const index = current(s), [back, on] = turn(s);
	return `<div class="card controls"><div class="run"><div class="group">${back}<h1>Round ${index + 1}</h1>${on}</div>${nextButton(s)}</div>${timerRow(s)}
			<div class="tools">${tools(s)}${btn('hostFull', 'Full screen')}</div>${mode ? `<p class="soft">${hint()}</p>` : ''}</div>
		${mySpot(s)}${roundCard(s, index, heading(s, index), { edit: true, tap: mode, now: true })}
		${index > 0 ? roundCard(s, index - 1, heading(s, index - 1), { edit: true }) : ''}
		${history(s)}${end}`;
}

/* Every round, newest first, or one player's */
function history(s) {
	// The current round has its own card until the session ends
	if (s.rounds.length < (s.ended ? 1 : 2)) return '';
	const names = shortNames(s), people = [...listed(s)].sort((a, b) => a.name.localeCompare(b.name));
	if (!people.some(p => p.id === find)) find = '';
	const had = s.rounds.map((r, i) => i).filter(i => !find || s.rounds[i].matches.some(m => playing(m).includes(find))).reverse();
	const count = map => people.filter(p => p.id !== find).map(p => [names.get(p.id), map.get(pairKey(find, p.id)) ?? 0]).filter(([, c]) => c).sort((a, b) => b[1] - a[1]).map(([name, c]) => `${esc(name)} ${c}`).join(', ') || 'None';
	const { partners, opponents } = find ? pairings(s.rounds) : {};
	return `<details class="card" id="host-history" ${historyOpen ?? s.ended ? 'open' : ''}><summary>All rounds</summary><div class="stack">
		<span class="arrow"><select id="host-find" aria-label="Show rounds with"><option value="">All players</option>${people.map(p => `<option value="${esc(p.id)}" ${p.id === find ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></span>
		${find ? `<p><b>Played with:</b> ${count(partners)}<br><b>Played against:</b> ${count(opponents)}</p>` : ''}
		${had.map(i => roundCard(s, i, `Round ${i + 1}`, { edit: true, only: find }, removeButton('hostDrop', `round-${i}`, `round ${i + 1}`))).join('')}</div></details>`;
}
/* Unset until it's tapped. It starts open once the session has ended. */
let historyOpen;
// The page can be drawn again before a toggle event arrives, so go by the tap
document.addEventListener('click', e => {
	const box = e.target.closest('summary')?.parentElement;
	if (box?.id === 'host-history') historyOpen = !box.open;
});
document.addEventListener('change', e => {
	if (e.target.id !== 'host-find') return;
	find = e.target.value;
	app.render();
	document.getElementById('host-find')?.focus({ preventScroll: true });
});

/* Shuffle all needs a second tap within a few seconds */
let armed = false, timer;
function sure() {
	const second = armed;
	clearTimeout(timer);
	armed = !second;
	if (!second) {
		app.render();
		timer = setTimeout(() => {
			armed = false;
			app.render();
		}, 3500);
	}
	return second;
}

const parts = key => [+key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
let drawn = 0;
export const actions = {
	hostNew: () => {
		// A tap too many doesn't draw another round
		if (Date.now() - drawn < 1000) return;
		const why = blocked(mine());
		if (why) return toast(why);
		stop();
		drawn = Date.now();
		commit(newRound, seed());
		scrollTo(0, 0);
	},
	hostLatest: () => {
		drawn = Date.now();
		stop();
		commit(showRound, mine().rounds.length - 1);
	},
	hostTurn: by => {
		stop();
		commit(showRound, current(mine()) + +by);
	},
	hostSwap: () => {
		mode = mode === 'swap' ? '' : 'swap';
		picked = '';
		app.render();
	},
	hostOut: () => {
		mode = mode === 'out' ? '' : 'out';
		picked = '';
		app.render();
	},
	hostTap: id => {
		const s = mine(), index = current(s);
		if (mode === 'out') return commit(sitOut, id, !player(s, id).out);
		const fixed = locked(s, index, id);
		if (fixed) return toast(`Clear the score on ${courtName(s.courts.find(c => c.id === fixed.court))} first`);
		if (!picked || picked === id) {
			picked = picked ? '' : id;
			return app.render();
		}
		const first = picked;
		picked = '';
		if (!commit(swap, index, first, id)) app.render();
	},
	hostRedraw: () => {
		const s = mine();
		if (scored(s.rounds.at(-1))) return toast('Clear the scores first');
		if (blocked(s)) return toast(blocked(s));
		if (!sure()) return;
		stop();
		commit(redrawRound, seed());
	},
	hostSwitch: key => commit(switchPartners, ...parts(key)),
	hostGame: key => {
		const [round, court] = parts(key);
		const { count, i } = showing(shown().state.rounds[round].matches.find(m => m.court === court), round);
		games[key] = (i + 1) % count;
		app.render();
	},
	hostDrop: id => {
		if (!secondTap(id)) return;
		stop();
		// A game picked for one round would show on another once they move up
		games = {};
		commit(deleteRound, +id.slice(6));
		app.render();
	},
	hostEnd: () => {
		stop();
		historyOpen = undefined;
		commit(endSession);
		scrollTo(0, 0);
	},
	hostResume: () => {
		commit(resumeSession);
		scrollTo(0, 0);
	},
	hostClear: () => openForm('hostClear', 'Clear all rounds?', "<p>This deletes every round and score. It can't be undone.</p>", 'Clear all rounds', { keep: 'Keep', look: 'hot' }),
};
export const forms = {
	hostClear: () => {
		stop();
		games = {};
		$('form').close();
		commit(clearRounds);
	},
};

/* ---------- players ---------- */
/* Someone's own court in the round on show. The host sees it too, if they're playing. */
function mySpot(s) {
	const id = me(s), last = s.rounds[current(s)];
	if (!last) return '<div class="card spot"><h2>Waiting for the first round</h2></div>';
	if (!id) return '';
	const names = shortNames(s), m = last.matches.find(x => playing(x).includes(id));
	if (!m) return `<div class="card spot rest"><h2>You're</h2><b class="big">${player(s, id).out ? 'Sitting out' : 'Resting'}</b><span>this round</span></div>`;
	const { a, b } = showing(m, 'spot'), [us, them] = a.includes(id) ? [a, b] : [b, a], partner = us.filter(x => x !== id);
	return `<div class="card spot"><h2>You're on</h2>
		<div class="where"><b class="big">${esc(courtName(s.courts.find(c => c.id === m.court) ?? { number: '?' }))}</b>${partner.length ? `<span>with ${team(partner, names)}</span>` : ''}</div>
		<span>against ${team(them, names)}</span></div>`;
}
/* What players see: their own court, then the round the host has on and every one before it, newest first */
export function watchRounds(s) {
	const last = current(s), top = s.ended ? endedNote : mySpot(s);
	if (last < 0) return top;
	const cards = s.rounds.slice(0, last + 1).map((r, i) => roundCard(s, i, heading(s, i), { own: true, now: i === last && !s.ended }));
	return `${top}${cards.pop()}${s.ended ? '' : btn('hostFull', 'Full screen')}${cards.reverse().join('')}`;
}
