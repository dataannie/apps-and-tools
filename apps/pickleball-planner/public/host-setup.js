import { $, btn, esc, search, toast } from './ui.js';
import { app } from './state.js';
import { closeList, combo, draw, lists } from './combo.js';
import { box, number, openForm, removeAll, removeButton, secondTap, values } from './form.js';
import { called, ordered } from './players.js';
import { grip, placeBox, unranked } from './host-rank.js';
import { commit, mine, shown } from './host-store.js';
import { BY, LEVELS, MODES, active, addCourts, addPlayers, courtName, isBusy, listed, nameTaken, numbered, openCourts, player, ranking, removeCourt, removeCourts, removePlayer, removePlayers, renameCourt, renamePlayer, setBy, setCourt, setFirstNames, setLevel, setMode, setSingles, setTarget, setWinBy, sitAllOut, sitOut, sorted, tidyName, UNNAMED } from './rounds.js';
import { TARGETS, isTarget, winBy } from './scores.js';

/* The Players and Courts tabs. Changes count from the next round. */
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const refocus = action => document.querySelector(`[data-a="${action}"]`)?.focus({ preventScroll: true });
const choice = (action, i, text, on, label = text) => `<button type="button" data-a="${action}" data-i="${i}" class="${on ? 'on' : ''}" aria-pressed="${on}" aria-label="${label}">${text}</button>`;

/* ---------- players ---------- */
/* People who are In on the planner session but not listed here */
function signedUp(s) {
	const id = app.S.hosted.find(h => h.id === shown().id)?.session, session = app.S.sessions.find(x => x.id === id);
	if (!session) return [];
	return ordered(session.players).map(p => (p.guest ? { name: called(p, session) } : fromGroup(p.id))).filter(p => p && !s.players.some(q => (p.member ? q.member === p.member : q.name === p.name)));
}
const fromGroup = id => {
	const m = app.S.members.find(x => x.id === id);
	return m && { name: m.name, member: m.id, level: m.level, rank: m.rank };
};

/* Whether this phone lists players by rank. It only counts while matching by ranking, and that's when they can be dragged. */
const byRank = () => localStorage.getItem('sort') !== 'name';

export function playersTab(s) {
	const people = sorted(s), here = active(s).length, more = signedUp(s).length;
	const places = new Map(ranking(s).map((p, i) => [p.id, i + 1])), ranks = s.by === 'ranking';
	const sorting = ranks && s.mode !== 'off', dragging = sorting && byRank(), rest = people.filter(p => p.rank == null);
	const row = p => {
		const name = esc(p.name);
		const skill = s.mode === 'off' ? '' : ranks ? placeBox(p, places.get(p.id)) : btn('hostLevel', p.level ?? 'Level', `small-btn level ${p.level ? `l${+p.level}` : ''}`, p.id, `${p.name}: ${p.level ? `level ${p.level}` : 'no level'}. Change it`);
		return `<li class="${p.out ? 'away' : ''}" data-rank="${esc(p.id)}"><div class="who-row">${dragging ? grip : ''}${btn('hostRename', name, 'rename', p.id, `Rename ${p.name}`)}${skill}
			<label class="tick only"><input type="checkbox" data-host-in="${esc(p.id)}" ${p.out ? '' : 'checked'} aria-label="${name} is playing"></label>${removeButton('hostRemove', p.id, p.name)}</div></li>`;
	};
	return `<div class="card"><div class="heading"><h2>${here} of ${plural(people.length, 'player')} in</h2>${people.length ? removeAll('hostClearPlayers', 'players') : ''}</div>
		${btn('hostAdd', 'Add players', 'go')}${more ? btn('hostSignedUp', `Add ${more} more from the session`) : ''}
		${people.length ? `${sorting ? `<div class="choices two" role="group" aria-label="Sort players">${choice('hostSort', 'name', 'Sort by name', !byRank())}${choice('hostSort', 'rank', 'Sort by rank', byRank())}</div>` : ''}<ul class="people ${dragging ? 'order' : ''}">${dragging ? ranking(s).map(row).join('') + (rest.length ? unranked : '') + rest.map(row).join('') : people.map(row).join('')}</ul>
		<div class="tools">${btn('hostAllIn', 'All in')}${btn('hostAllOut', 'All out')}</div>` : '<p class="soft">Nobody yet</p>'}</div>
		<div class="card"><h2>Even matching</h2><div class="choices">${Object.entries(MODES).map(([id, name]) => choice('hostMode', id, name, s.mode === id)).join('')}</div>
		${s.mode === 'off' ? '' : `<h2>Match by</h2><div class="choices two">${Object.entries(BY).map(([id, name]) => choice('hostBy', id, name, (s.by ?? 'levels') === id)).join('')}</div>`}</div>
		<div class="card"><h2>Names</h2><label class="tick"><input type="checkbox" id="host-first" ${s.firstNames ? 'checked' : ''}>First names only</label></div>`;
}

let picks = [];
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const isPicked = name => picks.some(p => same(p.name, name));
lists.host = typed => {
	const s = mine(), { list, add } = search(app.S.members, typed), has = m => listed(s).some(p => p.member === m.id || same(p.name, m.name));
	const taken = typed.trim() && (nameTaken(s, tidyName(typed)) || isPicked(tidyName(typed)));
	return [
		...list.filter(m => !has(m) && !isPicked(m.name)).map(m => ({ text: m.name, a: 'hostPick', i: 'member:' + m.id })),
		...(add && !taken ? [{ text: `Add "${add}"`, a: 'hostPick', i: 'name:' + add, fresh: true }] : []),
		...(taken ? [{ text: `${tidyName(typed)} is already listed`, note: true }] : []),
	];
};
function drawPicks() {
	$('picked').innerHTML = picks.map((p, i) => btn('hostUnpick', `${esc(p.name)} &#10005;`, '', i, `Remove ${p.name}`)).join('');
}
const pasted = text => text.split(/[\n,]+/).map(tidyName).filter(Boolean);
/* The person with a typed name. A new one joins the group. */
const known = name => {
	const m = app.S.members.find(x => same(x.name, name));
	return m ? fromGroup(m.id) : { name, ...(!UNNAMED.test(name) && { join: true }) };
};

/* ---------- courts ---------- */
export function courtsTab(s) {
	const courts = s.courts.filter(c => !c.gone), other = !TARGETS.includes(s.target);
	const row = c => {
		const called = esc(courtName(c));
		return `<li class="${c.off ? 'away' : ''}"><div class="who-row">${btn('hostCourtName', called, 'rename', c.id, `Rename ${courtName(c)}`)}
			${btn('hostSingles', c.singles ? 'Singles' : 'Doubles', 'small-btn', c.id, `${courtName(c)} is ${c.singles ? 'singles' : 'doubles'}. Change it`)}
			<label class="tick only"><input type="checkbox" data-host-court="${esc(c.id)}" ${c.off ? '' : 'checked'} aria-label="${called} is in use"></label>${removeButton('hostCut', c.id, courtName(c))}</div></li>`;
	};
	return `<div class="card"><h2>Scoring</h2><div class="scoring"><div class="choices"><span>Game to</span>${TARGETS.map(t => choice('hostTarget', t, t, s.target === t, `Game to ${t}`)).join('')}${choice('hostTargetForm', '', other ? s.target : 'Other', other, other ? `Game to ${s.target}. Change it` : 'Another score')}</div><div class="choices"><span>Win by</span>${[1, 2].map(b => choice('hostWinBy', b, b, winBy(s) === b, `Win by ${b}`)).join('')}</div></div></div>
		<div class="card"><div class="heading"><h2>${plural(openCourts(s).length, 'court')} in use</h2>${courts.length ? removeAll('hostClearCourts', 'courts') : ''}</div>
		${btn('hostAddCourt', 'Add court', 'go')}
		${courts.length ? `<ul class="people boxed">${courts.map(row).join('')}</ul>${courts.length > 1 ? `<div class="tools">${btn('hostAllDoubles', 'All doubles')}${btn('hostAllSingles', 'All singles')}</div>` : ''}` : '<p class="soft">No courts yet</p>'}</div>`;
}

let editing = '';
export const actions = {
	hostAdd: () => {
		picks = [];
		openForm('hostAdd', 'Add players', `${combo('host', 'Player', true)}<div class="picks" id="picked"></div>
			<label>Paste names, one per line<textarea name="names" rows="3" autocomplete="off"></textarea></label>${number('count', 'How many unnamed players', '', 'numeric')}`, 'Add');
	},
	hostPick: i => {
		const at = i.indexOf(':'), value = i.slice(at + 1);
		picks.push(i.startsWith('member:') ? fromGroup(value) : known(tidyName(value)));
		$('name').value = '';
		drawPicks();
		draw();
		if (document.activeElement !== $('name')) $('names').querySelector('button')?.focus({ preventScroll: true });
	},
	hostUnpick: i => {
		picks.splice(i, 1);
		drawPicks();
		if ($('names').innerHTML) draw();
	},
	hostSignedUp: () => commit(addPlayers, signedUp(mine())),
	hostRename: id => {
		editing = id;
		openForm('hostRename', 'Rename player', box('name', 'Name', player(mine(), id).name, 'autocomplete="off" maxlength="24"'));
	},
	hostRemove: id => {
		const s = mine(), { name } = player(s, id);
		if (isBusy(s, id)) return toast(`${name} is on a court. Swap them off first.`);
		if (secondTap(id)) commit(removePlayer, id);
	},
	hostClearPlayers: () => {
		const s = mine();
		if (listed(s).every(p => isBusy(s, p.id))) return toast('Everyone is on a court');
		if (!secondTap('hostClearPlayers')) return refocus('hostClearPlayers');
		commit(removePlayers);
		const left = listed(mine()).length;
		if (left) toast(`${plural(left, 'player')} still on court`);
		refocus('hostAdd');
	},
	hostLevel: id => {
		// No level, 1, 2, 3, then no level again
		commit(setLevel, id, [undefined, ...LEVELS][((player(mine(), id).level ?? 0) + 1) % (LEVELS.length + 1)]);
		document.querySelector(`[data-a="hostLevel"][data-i="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
	},
	hostMode: mode => commit(setMode, mode),
	hostSort: by => {
		localStorage.setItem('sort', by);
		app.render();
	},
	hostBy: by => commit(setBy, by),
	hostAllIn: () => commit(sitAllOut, false),
	hostAllOut: () => commit(sitAllOut, true),
	hostAddCourt: () => {
		commit(addCourts, 1);
		refocus('hostAddCourt');
	},
	hostCourtName: id => {
		editing = id;
		const c = mine().courts.find(x => x.id === id);
		openForm('hostCourtName', 'Rename court', box('name', 'Number or name', c.name || c.number, 'autocomplete="off" maxlength="24"'));
	},
	hostSingles: id => commit(setCourt, id, { singles: !mine().courts.find(c => c.id === id).singles }),
	hostCut: id => { if (secondTap(id)) commit(removeCourt, id); },
	hostClearCourts: () => {
		if (!secondTap('hostClearCourts')) return refocus('hostClearCourts');
		commit(removeCourts);
		refocus('hostAddCourt');
	},
	hostAllDoubles: () => commit(setSingles, false),
	hostAllSingles: () => commit(setSingles, true),
	hostTarget: t => commit(setTarget, +t),
	hostTargetForm: () => openForm('hostTarget', 'Winning score', number('target', 'Points', mine().target, 'numeric')),
	hostWinBy: by => commit(setWinBy, +by),
};

const saved = () => $('form').close();
export const forms = {
	hostAdd: () => {
		const { names, count } = values(), typed = tidyName($('name').value), n = count.trim() ? Number(count) : 0;
		if (!Number.isInteger(n) || n < 0 || n > 100) return toast('Use 100 or fewer');
		const people = [...picks, ...(typed ? [known(typed)] : []), ...pasted(names).map(known)];
		if (!people.length && !n) return toast('Choose a player');
		closeList();
		const before = listed(mine()).length;
		commit(s => {
			const next = addPlayers(s, people);
			return n ? addPlayers(next, numbered(next, n)) : next;
		});
		const added = listed(mine()).length - before;
		saved();
		toast(added ? `${added} added` : 'Already listed');
	},
	hostRename: () => {
		const name = tidyName(values().name), s = mine();
		if (!name) return toast('Add a name');
		if (nameTaken(s, name, editing)) return toast('That name is already listed');
		commit(renamePlayer, editing, name, known(name));
		saved();
	},
	hostCourtName: () => {
		if (!commit(renameCourt, editing, values().name)) return toast(tidyName(values().name) ? 'Another court has that name' : 'Add a number or name');
		saved();
	},
	hostTarget: () => {
		const target = Number(values().target);
		if (!isTarget(target)) return toast('Use 1 to 99');
		commit(setTarget, target);
		saved();
	},
};

document.addEventListener('change', e => {
	const { hostIn, hostCourt } = e.target.dataset;
	if (hostIn) commit(sitOut, hostIn, !e.target.checked);
	else if (hostCourt) commit(setCourt, hostCourt, { off: !e.target.checked });
	else if (e.target.id === 'host-first') commit(setFirstNames, e.target.checked);
	else return;
	const again = hostIn ? `[data-host-in="${CSS.escape(hostIn)}"]` : hostCourt ? `[data-host-court="${CSS.escape(hostCourt)}"]` : '#host-first';
	document.querySelector(again)?.focus({ preventScroll: true });
});
