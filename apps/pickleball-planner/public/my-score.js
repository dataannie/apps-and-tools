import { $, btn, esc, toast } from './ui.js';
import { openForm, redraw, showPicked } from './form.js';
import { addScore, shown } from './host-store.js';
import { me } from './host-rounds.js';
import { courtName, shortNames } from './rounds.js';
import { MOST_GAMES, MOST_POINTS, lineUpOf, lineUps, loserKeeps, sameGame, winner } from './scores.js';

/* The form for a player to add or change the score of a game they played.
   at is the round, court and game, with was as the saved game being changed. line is which of the three line-ups played.
   won is 'me', 'them' or 'tie'. top and low are the winners' and losers' points, with low null until it's picked.
   clearing is whether Clear score has been tapped once. other is whether the winners' points can be changed. A tie then has the same points in top and low. */
let at = null, line = 0, won = '', top = 0, low = null, other = false, clearing = false;

const state = () => shown()?.state;
const match = () => state()?.rounds[at.round]?.matches.find(m => m.court === at.court);
const ready = () => won && low !== null;
/* My team first, then the other one */
function teams() {
	const { a, b } = lineUps(match())[line], mine = me(state());
	return (a.includes(mine) ? [a, b] : [b, a]).map(ids => [...ids].sort((x, y) => (y === mine) - (x === mine)));
}

function open(round, i, court) {
	at = { round, court, i };
	clearing = false;
	const m = match(), was = m.games[i], from = was ?? m.games[i - 1];
	at.was = was;
	line = from ? Math.max(0, lineUpOf(from, m)) : 0;
	const side = was && winner(was), mine = was && (was.a.includes(me(state())) ? 'a' : 'b');
	won = !was ? '' : !side ? 'tie' : side === mine ? 'me' : 'them';
	top = was ? Math.max(...was.score) : state().target;
	low = was ? Math.min(...was.score) : null;
	other = won === 'tie' ? top > state().target : top !== state().target;
}

const choice = (action, i, text, on) => `<button type="button" data-a="${action}" data-i="${i}" class="${on ? 'on' : ''}" aria-pressed="${on}">${text}</button>`;
const pad = (label, from, to, text) => `<div class="pad by" role="group" aria-label="${label}">${Array.from({ length: from - to + 1 }, (_, i) => from - i).map(p => choice('myLow', p, text(p), low === p)).join('')}</div>`;

function show() {
	const s = state(), m = s && match();
	if (!m) return $('form').close();
	const names = shortNames(s), [us, them] = teams().map(ids => ids.map(id => (id === me(s) ? 'You' : esc(names.get(id) ?? '?'))).join(' &amp; '));
	const court = s.courts.find(c => c.id === at.court) ?? { number: '?' };
	const step = other ? `<div class="winner"><span class="label">${won === 'tie' ? 'Both teams' : "Winners' score"}</span>${btn('myTop', '&minus;', '', -1, 'One less')}<b>${top}</b>${btn('myTop', '+', '', 1, 'One more')}</div>` : '';
	const heading = `<div class="heading"><p><b>${won === 'tie' ? 'What was the score?' : 'By how much?'}</b></p>${other ? '' : btn('myOther', 'Different score', 'link')}</div>${step}`;
	const picks = won !== 'tie' ? pad('Score', top - 1, 0, p => `${top}-${p}`) : other ? '' : pad('Score', s.target, 0, p => `${p}-${p}`);
	openForm('myScore', `Round ${at.round + 1}, ${esc(courtName(court))}${at.i || m.games.length > 1 ? `, game ${at.i + 1}` : ''}`, `<div class="ends played"><p><b>${us}</b><span class="hint">against</span><b>${them}</b></p>${m.a.length === 2 ? btn('myPartners', 'Switch partners', 'small-btn') : ''}</div>
		<div class="ask"><p><b>Who won?</b></p><div class="won-by">${choice('myWon', 'me', 'I won', won === 'me')}${choice('myWon', 'them', 'I lost', won === 'them')}${choice('myWon', 'tie', 'Tie', won === 'tie')}</div></div>
		${won ? `<div class="ask">${heading}${picks}</div>` : ''}
		${ready() && at.i >= m.games.length - 1 && at.i + 1 < MOST_GAMES ? btn('myNext', `Save and add game ${at.i + 2}`) : ''}
		${at.was ? btn('myClear', clearing ? 'Tap again to clear' : m.games.length > 1 ? `Delete game ${at.i + 1}` : 'Clear score', 'hot') : ''}`, ready() ? `Save ${won === 'tie' ? low : top}-${low}` : 'Save');
}
const draw = () => redraw(show);

export const actions = {
	/* key is the round, game and court */
	myScore: key => {
		const [round, i, ...court] = key.split(':');
		open(+round, +i, court.join(':'));
		show();
		showPicked();
	},
	myWon: which => {
		// Going to or from a tie starts the score again. Swapping the winner keeps it.
		if (!won || (which === 'tie') !== (won === 'tie')) {
			top = state().target;
			low = null;
			other = false;
		}
		won = which;
		draw();
	},
	myLow: p => {
		low = +p;
		draw();
	},
	myOther: () => {
		other = true;
		if (won === 'tie') top = low ??= state().target;
		draw();
	},
	myTop: by => {
		const tie = won === 'tie', from = top;
		top = Math.min(MOST_POINTS, Math.max(tie ? 0 : 1, top + +by));
		low = tie ? top : loserKeeps(state(), from, top, low);
		draw();
	},
	myPartners: () => {
		line = (line + 1) % 3;
		draw();
	},
	myNext: () => save(true),
	myClear: () => {
		if (clearing) return submit({ a: [], b: [], score: [] });
		clearing = true;
		draw();
	},
};

let sending = false;
/* Send a game, or an empty one to clear it. next opens the game after it, once this one has saved. */
async function submit(game, next) {
	if (sending) return;
	sending = true;
	const saved = await addScore(at.round, at.court, at.i, { ...game, was: at.was });
	sending = false;
	if (!saved) return;
	// Someone else's score may have been kept instead
	if (!next || !$('form').open || !sameGame(match()?.games[at.i], game)) return $('form').close();
	open(at.round, at.i + 1, at.court);
	show();
	$('form').scrollTop = 0;
	$('form').focus();
}
function save(next) {
	if (!match()) {
		toast('That round has changed');
		return $('form').close();
	}
	if (!ready()) return toast(won ? 'Pick the score' : 'Pick who won');
	const { a, b } = lineUps(match())[line], high = won === 'tie' ? low : top, aWon = (won === 'me') === a.includes(me(state()));
	return submit({ a, b, score: aWon ? [high, low] : [low, high] }, next);
}
export const forms = { myScore: () => save() };
