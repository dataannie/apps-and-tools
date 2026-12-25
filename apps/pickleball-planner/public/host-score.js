import { $, btn, esc, toast } from './ui.js';
import { openForm, redraw } from './form.js';
import { addScore, commit, mine, shown } from './host-store.js';
import { clearGame, courtName, saveGame, setTarget, setWinBy, shortNames } from './rounds.js';
import { MOST_GAMES, MOST_POINTS, TARGETS, lineUpOf, lineUps, losingScore, winBy, winner } from './scores.js';

/* The form for one court's scores. The host can add, change and clear any game. A player can only add the next one.
   at is the round, court and game. line is which of the three line-ups played,
   won is 'a', 'b' or 'tie', and points has each side's score, with null until it's picked. */
let at = null, line = 0, won = '', points = [null, null], clearing = false;

const side = which => (which === 'a' ? 0 : 1);
const state = () => mine() ?? shown()?.state;
const match = () => state()?.rounds[at.round]?.matches.find(m => m.court === at.court);
const ready = () => won && points.every(p => p !== null);

/* Go to a game. A new one starts with the same partners as the game before. */
function open(i) {
	at.i = i;
	const m = match(), game = m.games[i], from = game ?? m.games[i - 1];
	line = from ? Math.max(0, lineUpOf(from, m)) : 0;
	won = game ? winner(game) || 'tie' : '';
	// A game's sides can be saved the other way round from its line-up
	points = game ? (game.a.includes(lineUps(m)[line].a[0]) ? [...game.score] : [...game.score].reverse()) : [null, null];
	clearing = false;
}

function show() {
	const s = state(), m = match(), host = !!mine();
	if (!m) return $('form').close();
	const names = shortNames(s), court = s.courts.find(c => c.id === at.court), sides = lineUps(m)[line], count = m.games.length;
	const team = which => sides[which].map(id => esc(names.get(id) ?? '?')).join('<br>');
	const pick = which => `<button type="button" data-a="scoreWon" data-i="${which}" class="team ${which} ${won === which ? 'chosen' : ''}" aria-pressed="${won === which}">${team(which)}${won === which ? '<small>Won</small>' : ''}</button>`;
	const pad = (label, action, from, to, chosen) => `<div class="pad" role="group" aria-label="${label}">${Array.from({ length: from - to + 1 }, (_, i) => from - i).map(p => `<button type="button" data-a="${action}" data-i="${p}" class="${chosen === p ? 'on' : ''}" aria-pressed="${chosen === p}">${p}</button>`).join('')}</div>`;
	let scores = '';
	if (won === 'tie') scores = `<p class="soft">Each side's score</p>${pad('Each side', 'scoreTie', Math.max(s.target, points[0] ?? 0), 0, points[0])}`;
	else if (won) {
		const top = points[side(won)], fixed = losingScore(s, top);
		scores = `<div class="winner"><span class="soft">Winners' score</span>${btn('scoreStep', '&minus;', '', -1, 'One less')}<b>${top}</b>${btn('scoreStep', '+', '', 1, 'One more')}</div>
			<p class="soft">Other side's score</p>${pad('Other side', 'scoreLost', fixed ?? top - 1, fixed ?? 0, points[1 - side(won)])}`;
	}
	const tabs = count && host ? `<div class="choices">${Array.from({ length: Math.min(count + 1, MOST_GAMES) }, (_, i) => `<button type="button" data-a="scoreGame" data-i="${i}" class="${i === at.i ? 'on' : ''}" aria-pressed="${i === at.i}">${i < count ? `Game ${i + 1}<br>${m.games[i].score.join('-')}` : `+ Game ${i + 1}`}</button>`).join('')}</div>` : '';
	const partners = m.a.length === 2 ? btn('scorePartners', 'Switch partners') : '';
	const rules = !host ? partners : `<div class="choices">${btn('scoreTarget', `Game to ${s.target}`, '', '', `Game to ${s.target}. Change it`)}${btn('scoreWinBy', `Win by ${winBy(s)}`, '', '', `Win by ${winBy(s)}. Change it`)}${partners}</div>`;
	openForm('score', `${esc(courtName(court))}, round ${at.round + 1}${!host && at.i ? `, game ${at.i + 1}` : ''}`, `${tabs}${rules}<p><b>${won ? 'Pick the score' : 'Who won?'}</b></p>
		<div class="teams">${pick('a')}<button type="button" data-a="scoreWon" data-i="tie" class="${won === 'tie' ? 'on' : ''}" aria-pressed="${won === 'tie'}">Tie</button>${pick('b')}</div>${scores}
		${host && ready() && at.i >= count - 1 && at.i + 1 < MOST_GAMES ? btn('scoreNext', `Save and add game ${at.i + 2}`) : ''}
		${host && at.i < count ? btn('scoreClear', clearing ? 'Tap again to clear' : count > 1 ? `Delete game ${at.i + 1}` : 'Clear score', 'hot') : ''}`, ready() ? `Save ${points.join('-')}` : 'Save');
}
const draw = () => redraw(show);

let sending = false;
/* Returns whether the form is finished with. A player's score has to reach the server first. */
function save() {
	if (!ready() || !match()) {
		toast(!match() ? 'That round has changed' : won ? 'Pick the score' : 'Pick who won');
		return false;
	}
	const { a, b } = lineUps(match())[line], game = { a, b, score: [...points] };
	if (!mine()) return addScore(at.round, at.court, at.i, game);
	commit(saveGame, at.round, at.court, at.i, game);
	return true;
}

export const actions = {
	hostScore: key => {
		const cut = key.indexOf(':');
		at = { round: +key.slice(0, cut), court: key.slice(cut + 1), i: 0 };
		const count = match().games.length;
		open(mine() ? Math.max(0, count - 1) : count);
		show();
	},
	scoreGame: i => {
		open(+i);
		draw();
	},
	scoreWon: which => {
		const { target } = state();
		won = which;
		points = which === 'tie' ? [null, null] : which === 'a' ? [target, null] : [null, target];
		draw();
	},
	scoreStep: by => {
		const us = side(won), s = state(), top = Math.min(MOST_POINTS, Math.max(1, points[us] + +by)), them = points[1 - us];
		points[us] = top;
		points[1 - us] = losingScore(s, top) ?? (them !== null && them < top ? them : null);
		draw();
	},
	scoreLost: p => {
		points[1 - side(won)] = +p;
		draw();
	},
	scoreTie: p => {
		points = [+p, +p];
		draw();
	},
	scorePartners: () => {
		line = (line + 1) % 3;
		won = '';
		points = [null, null];
		draw();
	},
	scoreTarget: () => {
		const { target } = mine();
		commit(setTarget, TARGETS[(TARGETS.indexOf(target) + 1) % TARGETS.length]);
		// Winners still on the old target move to the new one
		if (won && won !== 'tie' && points[side(won)] === target) actions.scoreWon(won);
		else draw();
	},
	scoreWinBy: () => {
		commit(setWinBy, winBy(mine()) === 2 ? 1 : 2);
		if (won && won !== 'tie') actions.scoreStep(0);
		else draw();
	},
	scoreNext: () => {
		if (!save()) return;
		open(at.i + 1);
		draw();
	},
	scoreClear: () => {
		if (!clearing) {
			clearing = true;
			return draw();
		}
		commit(clearGame, at.round, at.court, at.i);
		if (!match().games.length) return $('form').close();
		open(Math.max(0, at.i - 1));
		draw();
	},
};
export const forms = {
	score: async () => {
		if (sending) return;
		sending = true;
		const saved = await save();
		sending = false;
		if (saved) $('form').close();
	},
};
