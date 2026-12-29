import test from 'node:test';
import assert from 'node:assert/strict';
import * as r from '../public/rounds.js';
import { courtsToFill, pairKey } from '../public/draw.js';

const start = (players, courts, more = {}) => ({ ...r.addCourts(r.addPlayers(r.empty(), Array.from({ length: players }, (_, i) => ({ name: `N${i + 1}` }))), courts), ...more });
const rounds = (s, count, seed = 1) => {
	for (let i = 0; i < count; i++) s = r.newRound(s, seed * 1000 + i);
	return s;
};
const id = (s, name) => s.players.find(p => p.name === name).id;
const spread = list => Math.max(...list) - Math.min(...list);
const last = s => s.rounds.at(-1);
const resting = (s, who) => last(s).resting.includes(who);

for (const [players, courts] of [[5, 1], [7, 1], [9, 2], [10, 2], [13, 3], [16, 4], [18, 3]]) {
	test(`${players} players on ${courts} courts play the same number of games and never rest twice in a row`, () => {
		for (const mode of ['off', 'teams', 'similar']) {
			let s = start(players, courts, { mode });
			s.players.forEach((p, i) => (p.level = (i % 3) + 1));
			for (let i = 0; i < 12; i++) {
				const before = s.rounds.length ? last(s).resting : [];
				s = r.newRound(s, i + players);
				assert.ok(spread(s.players.map(p => r.played(s, p.id))) <= 1);
				if (players <= courts * 8) assert.ok(!last(s).resting.some(p => before.includes(p)));
				const all = [...last(s).matches.flatMap(r.playing), ...last(s).resting];
				assert.deepEqual([...all].sort(), s.players.map(p => p.id).sort());
			}
		}
	});
}

test('nobody repeats a partner while there are enough others', () => {
	const s = rounds(start(18, 3), 10);
	assert.equal(Math.max(...r.pairings(s.rounds).partners.values()), 1);
});

test('the first round is random, and the same seed gives the same round', () => {
	const s = start(10, 2), rest = {};
	assert.deepEqual(r.newRound(s, 7), r.newRound(s, 7));
	for (let i = 0; i < 1500; i++) for (const p of last(r.newRound(s, i)).resting) rest[p] = (rest[p] ?? 0) + 1;
	// Each of the 10 should rest in about 300
	for (const p of s.players) assert.ok(rest[p.id] > 240 && rest[p.id] < 360, `${p.name} ${rest[p.id]}`);
});

test('someone who arrives late plays straight away, then takes turns like everyone else', () => {
	for (const [players, courts] of [[8, 2], [9, 2], [10, 2], [12, 2], [20, 4]]) {
		let s = r.addPlayers(rounds(start(players, courts), 6), [{ name: 'Late' }]);
		const late = id(s, 'Late');
		let run = 0, longest = 0;
		for (let i = 0; i < 12; i++) {
			s = r.newRound(s, i);
			if (!i) assert.ok(!resting(s, late));
			run = resting(s, late) ? 0 : run + 1;
			longest = Math.max(longest, run);
		}
		const others = s.players.filter(p => p.id !== late).map(p => s.rounds.slice(6).filter(x => !x.resting.includes(p.id)).length);
		const theirs = s.rounds.slice(6).filter(x => !x.resting.includes(late)).length;
		assert.ok(theirs <= Math.max(...others) + 1 && theirs >= Math.min(...others) - 1, `${players}: ${theirs} of ${others}`);
		assert.ok(longest < 12, `${players}: ${longest} in a row`);
	}
});

test('someone back from a break starts level with the group', () => {
	let s = rounds(start(10, 2), 2);
	s = rounds(r.sitOut(s, s.players[0].id, true), 5, 2);
	s = r.sitOut(s, s.players[0].id, false);
	const from = s.rounds.length;
	s = rounds(s, 10, 3);
	const rests = s.rounds.slice(from).filter(x => x.resting.includes(s.players[0].id)).length;
	assert.ok(rests >= 1 && rests <= 3, `${rests}`);
});

test('sitting out and back in without missing a round changes nothing', () => {
	const s = rounds(start(5, 1), 1), p = last(s).resting[0];
	const back = r.sitOut(r.sitOut(s, p, true), p, false);
	assert.equal(back.players.find(q => q.id === p).credit, undefined);
	assert.ok(!resting(r.newRound(back, 3), p));
});

test('drawing a round again lets a late arrival in without a head start', () => {
	let s = r.addPlayers(rounds(start(8, 2), 1), [{ name: 'Late' }]);
	s = r.redrawRound(s, 5);
	assert.equal(s.rounds.length, 1);
	assert.equal(s.players.at(-1).credit, 0);
	assert.equal(last(s).resting.length, 1);
});

test('deleting an earlier round leaves a late arrival level with the group', () => {
	for (const seed of [1, 2, 3, 4, 5]) {
		let s = r.addPlayers(rounds(start(8, 1), 8, seed), [{ name: 'Late' }]);
		for (let i = 0; i < 3; i++) s = r.deleteRound(s, 0);
		assert.ok(!resting(r.newRound(s, seed), id(s, 'Late')));
	}
});

test('All out then All in brings someone who missed rounds back level with the group', () => {
	let s = rounds(start(10, 2), 2);
	const back = s.players[0].id;
	s = rounds(r.sitOut(s, back, true), 8, 2);
	s = rounds(r.sitAllOut(r.sitAllOut(s, true), false), 8, 3);
	assert.ok(s.rounds.slice(10).some(x => x.resting.includes(back)));
});

test('groups mix when there are twice as many players as spots', () => {
	for (const [players, courts] of [[8, 1], [16, 2]]) for (const seed of [1, 2, 3, 4]) {
		const s = rounds(start(players, courts), 12, seed), pairs = r.pairings(s.rounds).met.size;
		// Two halves that never mixed would meet at most this many
		assert.ok(pairs > 2 * (players / 2) * (players / 2 - 1) / 2, `${players}: ${pairs}`);
	}
});

test('nobody rests longer than they need to', () => {
	for (const [players, courts, most] of [[8, 1, 2], [9, 1, 2], [10, 1, 2], [12, 1, 3], [20, 2, 2]]) for (const seed of [1, 2, 3, 4, 5, 6]) {
		const s = rounds(start(players, courts), 14, seed);
		for (const p of s.players) {
			const longest = Math.max(...s.rounds.map(x => (x.resting.includes(p.id) ? 'r' : ' ')).join('').split(' ').map(x => x.length));
			assert.ok(longest <= most, `${players} on ${courts}: ${longest}`);
		}
	}
});

test('singles turns are shared when there are doubles courts too', () => {
	for (const [players, courts, singles] of [[7, 2, 1], [8, 2, 1], [10, 3, 1], [14, 4, 2]]) for (const seed of [1, 2, 3, 4, 5, 6]) {
		let s = start(players, courts);
		for (const c of s.courts.slice(-singles)) s = r.setCourt(s, c.id, { singles: true });
		s = rounds(s, 12, seed);
		const turns = s.players.map(p => s.rounds.filter(x => x.matches.some(m => m.a.length === 1 && r.playing(m).includes(p.id))).length);
		assert.ok(spread(turns) <= 2, `${players} on ${courts}: ${turns}`);
	}
});

test('a court removed partway through a round gives its players no game', () => {
	let s = rounds(start(8, 2), 1);
	const [cut, kept] = last(s).matches;
	s = r.removeCourt(s, cut.court);
	assert.deepEqual(last(s).matches, [kept]);
	for (const p of r.playing(cut)) assert.deepEqual([r.played(s, p), r.rests(s, p)], [0, 1]);
	assert.deepEqual([...r.playing(last(r.newRound(s, 2)).matches[0])].sort(), [...r.playing(cut)].sort());
	// A finished game stays
	let done = rounds(start(8, 2), 1);
	const m = last(done).matches[0];
	done = r.removeCourt(r.saveGame(done, 0, m.court, 0, { a: m.a, b: m.b, score: [11, 4] }), m.court);
	assert.equal(last(done).matches.length, 2);
	assert.equal(r.openCourts(done).length, 1);
});

test('partners switched for a second game count in the next draw', () => {
	let s = rounds(start(4, 1), 1);
	const m = last(s).matches[0], [w, x] = m.a, [y, z] = m.b;
	s = r.saveGame(s, 0, m.court, 0, { a: [w, x], b: [y, z], score: [11, 5] });
	s = r.saveGame(s, 0, m.court, 1, { a: [w, y], b: [x, z], score: [11, 9] });
	const { partners, met } = r.pairings(s.rounds);
	assert.equal(partners.get(pairKey(w, y)), 1);
	assert.equal(met.get(pairKey(w, x)), 1);
	for (let i = 0; i < 40; i++) {
		const next = last(r.newRound(s, i)).matches[0];
		assert.ok([next.a, next.b].some(t => t.includes(w) && t.includes(z)));
	}
});

test('skill levels make games more even', () => {
	const share = mode => {
		let good = 0, all = 0;
		for (let t = 0; t < 6; t++) {
			let s = start(14, 3, { mode });
			s.players.forEach((p, i) => (p.level = ((i * 7 + t) % 3) + 1));
			s = rounds(s, 8, t + 1);
			const level = p => r.player(s, p).level, sum = team => team.reduce((n, p) => n + level(p), 0);
			for (const m of s.rounds.flatMap(x => x.matches)) {
				const levels = r.playing(m).map(level);
				all++;
				if (mode === 'similar' ? spread(levels) <= 1 : sum(m.a) === sum(m.b)) good++;
			}
			assert.ok(spread(s.players.map(p => r.played(s, p.id))) <= 1);
		}
		return good / all;
	};
	assert.ok(share('teams') > 0.7, `${share('teams')}`);
	assert.ok(share('similar') > 0.7, `${share('similar')}`);
});

const order = s => r.ranking(s).map(p => p.name);

test('ranking makes teams more even than levels do', () => {
	const gap = by => {
		let sum = 0, all = 0;
		for (let t = 0; t < 6; t++) {
			let s = start(16, 3, { mode: 'teams', by });
			// N1 is the strongest. Levels put the players in three groups.
			s = s.players.reduce((now, p, i) => r.setLevel(r.setPlace(now, p.id, i + 1), p.id, 3 - Math.floor((i * 3) / 16)), s);
			s = rounds(s, 8, t + 1);
			const at = team => team.reduce((n, p) => n + s.players.findIndex(q => q.id === p), 0);
			for (const m of s.rounds.flatMap(x => x.matches)) {
				sum += Math.abs(at(m.a) - at(m.b));
				all++;
			}
			assert.ok(spread(s.players.map(p => r.played(s, p.id))) <= 1);
		}
		return sum / all;
	};
	assert.ok(gap('ranking') < gap('levels') / 2, `${gap('ranking')} and ${gap('levels')}`);
});

test('similar skill keeps the strongest and weakest apart, and someone without a rank is in the middle', () => {
	let s = start(12, 3, { mode: 'similar', by: 'ranking' });
	for (const [i, p] of s.players.slice(0, 11).entries()) s = r.setPlace(s, p.id, i + 1);
	s = rounds(s, 8);
	const met = r.pairings(s.rounds).met, times = (x, y) => met.get(pairKey(id(s, x), id(s, y))) ?? 0;
	assert.equal(times('N1', 'N11'), 0);
	assert.ok(times('N12', 'N6') > times('N12', 'N1'));
	assert.ok(times('N12', 'N6') > times('N12', 'N11'));
});

test('a player can be put in any place, or have their rank taken away', () => {
	let s = start(4, 1);
	for (const name of ['N1', 'N2', 'N3']) s = r.setPlace(s, id(s, name), 99);
	assert.deepEqual(order(s), ['N1', 'N2', 'N3']);
	s = r.setPlace(s, id(s, 'N3'), 1);
	assert.deepEqual(order(s), ['N3', 'N1', 'N2']);
	s = r.setPlace(s, id(s, 'N4'), 2);
	assert.deepEqual(order(s), ['N3', 'N4', 'N1', 'N2']);
	assert.equal(r.setPlace(s, id(s, 'N4'), 2), s);
	s = r.setPlace(s, id(s, 'N3'), null);
	assert.deepEqual(order(s), ['N4', 'N1', 'N2']);
	assert.equal(r.setPlace(s, id(s, 'N3'), null), s);
	// Moving into the same gap over and over still works
	for (let i = 0; i < 200; i++) s = r.setPlace(s, id(s, i % 2 ? 'N1' : 'N2'), 2);
	assert.deepEqual(order(s), ['N4', 'N1', 'N2']);
});

test('moving one player leaves the ranks of the others alone, unless they tie', () => {
	const ranks = [1, 5, 9], people = ranks.map((rank, i) => ({ name: `N${i + 1}`, rank }));
	let s = r.addPlayers(r.empty(), people);
	s = r.setPlace(s, id(s, 'N3'), 1);
	assert.deepEqual(s.players.slice(0, 2).map(p => p.rank), [1, 5]);
	assert.ok(s.players[2].rank < 1);
	// Two people can be given the same rank in different sessions
	s = r.addPlayers(r.empty(), [...people, { name: 'N4', rank: 5 }]);
	assert.deepEqual(order(s), ['N1', 'N2', 'N4', 'N3']);
	s = r.setPlace(s, id(s, 'N4'), 2);
	assert.deepEqual(order(s), ['N1', 'N4', 'N2', 'N3']);
	s = r.setPlace(s, id(s, 'N3'), 3);
	assert.deepEqual(order(s), ['N1', 'N4', 'N3', 'N2']);
});

test('ranking the rest puts them after everyone else, by level and then A-Z', () => {
	let s = start(5, 1);
	s = r.setPlace(s, id(s, 'N5'), 1);
	s = r.setLevel(r.setLevel(s, id(s, 'N3'), 3), id(s, 'N1'), 1);
	assert.deepEqual(order(r.rankRest(s)), ['N5', 'N3', 'N2', 'N4', 'N1']);
});

test('a player removed after playing keeps their place in earlier rounds, and can come back', () => {
	let s = rounds(start(5, 1), 1);
	const p = last(s).resting[0], busy = last(s).matches[0].a[0], { name } = r.player(s, p);
	assert.equal(r.removePlayer(s, busy), s);
	s = r.removePlayer(s, p);
	assert.deepEqual([r.listed(s).length, s.players.length], [4, 5]);
	s = r.addPlayers(s, [{ name }]);
	assert.deepEqual([r.listed(s).length, r.player(s, p).gone], [5, false]);
	assert.equal(r.addPlayers(s, [{ name: name.toLowerCase() }]).players.length, 5);
});

test('removing everyone keeps players on a court, and removing every court keeps finished games', () => {
	let s = rounds(start(10, 2), 1);
	const [m, cut] = last(s).matches;
	const on = last(s).matches.flatMap(r.playing).sort();
	assert.deepEqual(r.listed(r.removePlayers(s)).map(p => p.id).sort(), on);
	assert.deepEqual(r.removePlayers(start(6, 1)).players, []);
	s = r.removeCourts(r.saveGame(s, 0, m.court, 0, { a: m.a, b: m.b, score: [11, 4] }));
	assert.equal(r.openCourts(s).length, 0);
	assert.deepEqual(last(s).matches.map(x => x.court), [m.court]);
	assert.ok(r.playing(cut).every(p => last(s).resting.includes(p)));
	// The next court is number 1 again
	assert.equal(r.openCourts(r.addCourts(s, 1))[0].number, 1);
});

test('swapping keeps everyone in one place, and a court with a score is locked', () => {
	let s = rounds(start(5, 1), 1);
	const m = last(s).matches[0], [on] = m.a, [off] = last(s).resting;
	s = r.swap(s, 0, on, off);
	assert.deepEqual([last(s).matches[0].a[0], last(s).resting, r.played(s, on), r.played(s, off)], [off, [on], 0, 1]);
	// Someone who has just arrived can take a spot
	const more = r.addPlayers(s, [{ name: 'Late' }]), late = id(more, 'Late');
	const swapped = r.swap(more, 0, off, late);
	assert.ok(r.playing(last(swapped).matches[0]).includes(late) && last(swapped).resting.includes(off));
	const now = last(s).matches[0];
	const done = r.saveGame(s, 0, now.court, 0, { a: now.a, b: now.b, score: [7, 7] });
	assert.equal(r.swap(done, 0, off, on), done);
	assert.equal(r.redrawRound(done, 1), done);
	assert.equal(r.switchPartners(done, 0, now.court), done);
	assert.notEqual(r.redrawRound(r.clearGame(done, 0, now.court, 0), 1), done);
});

test('switching partners goes through all three ways and back', () => {
	let s = rounds(start(4, 1), 1);
	const { court } = last(s).matches[0], seen = new Set(), first = last(s).matches[0];
	for (let i = 0; i < 3; i++) {
		seen.add(pairKey(...last(s).matches[0].a));
		s = r.switchPartners(s, 0, court);
	}
	assert.equal(seen.size, 3);
	assert.deepEqual([...last(s).matches[0].a].sort(), [...first.a].sort());
});

test('courts fill to seat the most people, and doubles win a tie', () => {
	const d = { id: 'd' }, x = { id: 'x', singles: true }, y = { id: 'y', singles: true };
	const filled = n => courtsToFill([d, x, y], n).map(c => c.id).join('');
	assert.deepEqual([2, 4, 6, 8, 9].map(filled), ['x', 'd', 'dx', 'dxy', 'dxy']);
	assert.match(r.blocked(start(3, 1)), /4 players/);
	assert.match(r.blocked(start(3, 0)), /court/);
	assert.equal(r.blocked(r.setSingles(start(2, 1), true)), '');
});

test('an unnamed player joins the group once they have a name', () => {
	let s = r.addPlayers(r.empty(), [{ name: 'P1' }, { name: 'P2' }, { name: 'Kat', member: 'm1' }]);
	s = r.renamePlayer(s, 'p1', 'Ben', { name: 'Ben', join: true });
	s = r.renamePlayer(s, 'p2', 'Sam', { name: 'Sam', member: 'm2', level: 3, rank: null });
	// A member stays the same member
	s = r.renamePlayer(s, 'p3', 'Kathy', { name: 'Kathy', join: true });
	assert.deepEqual(s.players.map(p => [p.name, p.member, p.join, p.level]), [['Ben', undefined, true, undefined], ['Sam', 'm2', undefined, 3], ['Kathy', 'm1', undefined, undefined]]);
	assert.equal(r.renamePlayer(s, 'p1', 'P1').players[0].join, undefined);
	// Someone renamed while the name was being saved still has to join
	assert.equal(r.linkPlayers(s, [{ id: 'p1', name: 'Bne', member: 'm3' }]).players[0].join, true);
	assert.deepEqual(r.linkPlayers(s, [{ id: 'p1', name: 'Ben', member: 'm3' }]).players[0], { id: 'p1', name: 'Ben', member: 'm3' });
});

test('courts can be renumbered or named, without two the same', () => {
	let s = start(0, 3);
	const [a, b] = s.courts;
	assert.equal(r.renameCourt(s, a.id, '2'), s);
	s = r.renameCourt(s, a.id, 'Venus');
	assert.equal(r.courtName(s.courts[0]), 'Venus');
	assert.equal(r.renameCourt(s, b.id, 'venus'), s);
	assert.equal(r.courtName(r.renameCourt(s, a.id, '7').courts[0]), 'Court 7');
	assert.equal(r.courtName(r.renameCourt(s, a.id, '7B').courts[0]), 'Court 7B');
});

test('people who share a first name get an initial', () => {
	const s = r.addPlayers(r.empty(), ['Alex Smith', 'Alex Jones', 'Kim Lee', 'Sam', 'Sam Ray'].map(name => ({ name })));
	assert.deepEqual([...r.shortNames(s).values()], ['Alex S.', 'Alex J.', 'Kim', 'Sam', 'Sam R.']);
	assert.equal(r.shortNames(r.setFirstNames(s, false)).get(s.players[2].id), 'Kim Lee');
});

test('the timer counts down, pauses, resets and starts afresh each round', () => {
	let s = start(4, 1);
	assert.equal(r.showLeft(r.timeLeft(s.timer)), '12:00');
	s = r.startTimer(s, 1000);
	assert.equal(r.showLeft(r.timeLeft(s.timer, 61000)), '11:00');
	s = r.pauseTimer(s, 61000);
	assert.equal(r.showLeft(r.timeLeft(s.timer, 999000)), '11:00');
	s = r.startTimer(s, 100000);
	assert.equal(r.timeLeft(s.timer, 9e9), 0);
	assert.equal(r.showLeft(r.timeLeft(r.newRound(s, 1).timer)), '12:00');
	s = r.setMinutes(s, 8);
	assert.equal(r.showLeft(r.timeLeft(r.resetTimer(s).timer)), '8:00');
	assert.equal(r.setMinutes(s, 0), s);
});

test('the player list goes A-Z, with P2 before P10', () => {
	const s = r.addPlayers(r.empty(), ['P10', 'sam', 'P2', 'Kat'].map(name => ({ name })));
	assert.deepEqual(r.sorted(s).map(p => p.name), ['Kat', 'P2', 'P10', 'sam']);
});

test('going back to a round drawn over by mistake keeps the new one and brings the timer back', () => {
	let s = r.startTimer(r.newRound(start(5, 1), 1), 1000);
	const ticking = s.timer;
	s = r.newRound(s, 2);
	assert.deepEqual([r.current(s), s.timer.ends], [1, 0]);
	const extra = s.rounds[1];
	s = r.showRound(s, 0);
	assert.deepEqual([r.current(s), s.timer, s.rounds.length], [0, ticking, 2]);
	s = r.showRound(s, 1);
	assert.deepEqual([r.current(s), s.on, s.timer.ends, s.timer.left, s.rounds[1]], [1, undefined, 0, 720000, extra]);
	// Once the new round's timer has started, looking back leaves it alone
	s = r.startTimer(s, 5000);
	assert.equal(r.showRound(s, 0).timer.ends, s.timer.ends);
	assert.equal(r.showRound(s, 5), s);
	assert.equal(r.showRound(s, -1), s);
});

test('the round showing stays right when rounds are drawn, shuffled or deleted', () => {
	const s = r.showRound(rounds(start(5, 1), 4), 1);
	assert.equal(r.current(s), 1);
	assert.deepEqual([0, 1, 2, 3].map(n => r.current(r.deleteRound(s, n))), [0, 2, 1, 1]);
	assert.equal(r.current(r.newRound(s, 9)), 4);
	assert.equal(r.current(r.clearRounds(s)), -1);
	// Deleting a round drawn by mistake brings the timer back too
	let t = r.startTimer(r.newRound(start(5, 1), 1), 1000);
	const { timer } = t;
	t = r.newRound(t, 2);
	assert.deepEqual(r.deleteRound(t, 1).timer, timer);
	t = r.redrawRound(t, 3);
	assert.deepEqual(r.showRound(t, 0).timer, timer);
});

test('ending a session keeps its rounds and stops the timer, and it can be resumed', () => {
	const s = r.startTimer(rounds(start(5, 1), 3), 1000), ended = r.endSession(s, 61000);
	assert.equal(ended.ended, true);
	assert.deepEqual(ended.rounds, s.rounds);
	assert.deepEqual([ended.timer.ends, ended.timer.left], [0, (r.MINUTES - 1) * 60000]);
	assert.equal(r.endSession(ended), ended);
	assert.deepEqual(r.resumeSession(ended), { ...s, timer: ended.timer });
	assert.equal(r.resumeSession(s), s);
	assert.equal(r.clearRounds(ended).ended, undefined);
});

test('someone was there if they had a round, as a member or under their name', () => {
	const s = r.addCourts(r.addPlayers(r.empty(), [{ name: 'Sam', member: 'm1' }, { name: 'Kat' }, { name: 'Ben' }, { name: 'Lee' }]), 1), me = { id: 'm1', name: 'Sam' };
	assert.equal(r.wasThere(s, me), false);
	const played = r.addPlayers(r.newRound(s, 1), [{ name: 'Late', member: 'm3' }]);
	assert.equal(r.wasThere(played, me), true);
	assert.equal(r.wasThere(played, { id: 'm2', name: 'kat' }), true);
	assert.equal(r.wasThere(played, { id: 'm3', name: 'Late' }), false);
	assert.equal(r.wasThere(played, { id: 'm4', name: 'Sam' }), false);
});
