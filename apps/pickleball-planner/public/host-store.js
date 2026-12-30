import { toast } from './ui.js';
import { api, page } from './api.js';
import { app, organiser } from './state.js';
import { addScores, linkPlayers, spotOf, wasThere } from './rounds.js';

/* The hosted session being looked at. The hosting phone keeps its own copy, changes that first and then sends it
   to the server, so it carries on without reception. Every other phone checks the server for changes. */
const CHECK = 10000, RETRY = 8000, LIST = 30000;

const read = key => {
	try {
		return JSON.parse(localStorage.getItem(key));
	} catch {
		return null;
	}
};
export function device() {
	const id = localStorage.getItem('device') ?? crypto.randomUUID();
	localStorage.setItem('device', id);
	return id;
}

/* What is being looked at: { id, mine, host, version, total, state }. mine means this phone is hosting,
   and unsaved that the server doesn't have the latest change yet. got has the ids of players' scores taken in since. */
let live = null;
/* Every copy on this phone, by id */
const copies = new Map(Object.keys(localStorage).filter(k => k.startsWith('host:')).map(k => [k.slice(5), read(k)]).filter(([, c]) => c?.state));
export let offline = false;
/* Changes only go to the group that the copy is from. Those from before there were several groups are the first one's. */
const here = copy => !app.S.admin && (copy.group ?? 'first') === (app.S.in?.id ?? 'first');

export const shown = () => (live?.id === app.hosting ? live : null);
/* The session if this phone can change it */
export const mine = () => (shown()?.mine && organiser() ? live.state : null);

/* Keep the Sessions tab's card in step with what is being looked at */
function note() {
	const h = app.S.hosted?.find(x => x.id === live.id);
	if (h && live.state) Object.assign(h, { rounds: live.state.rounds.length, ended: !!live.state.ended, played: wasThere(live.state, app.S.me), spot: spotOf(live.state, app.S.me.id) });
}

function keep(latest) {
	const copy = { ...latest, group: latest.group ?? app.S.in?.id };
	copies.set(copy.id, copy);
	try {
		localStorage.setItem('host:' + copy.id, JSON.stringify(copy));
		if (app.S.me && !app.S.offline) localStorage.setItem('host-app', JSON.stringify({ me: app.S.me, in: app.S.in, members: app.S.members, test: app.S.test }));
	} catch {
		toast('This phone is out of space');
	}
}
function drop(id) {
	copies.delete(id);
	localStorage.removeItem('host:' + id);
}
// Copies the server already has are only needed on the day
for (const [id, c] of copies) if (!c.unsaved && Date.now() - c.at > 2 * 24 * 60 * 60 * 1000) drop(id);

/* Change the session with one of the functions in rounds.js. Returns false if nothing changed. */
export function commit(run, ...args) {
	const state = mine();
	if (!state) return false;
	const next = run(state, ...args);
	if (next === state) return false;
	live = { ...live, state: next, total: next.rounds.length, unsaved: true, at: Date.now() };
	keep(live);
	note();
	app.render();
	push(live.id);
	return true;
}

/* ---------- sending ---------- */
const sending = new Set();
function setOffline(now) {
	if (offline === now) return;
	offline = now;
	app.render();
}
function lost(id, host) {
	drop(id);
	if (live?.id === id) live = { ...live, mine: false, host, version: '' };
	toast(`${host} is hosting now`);
	app.render();
	check();
}
async function push(id) {
	const copy = copies.get(id);
	if (!copy?.unsaved || !here(copy) || sending.has(id)) return;
	sending.add(id);
	let again = false;
	try {
		const { taken, joined = [] } = await api('hosted/save', { id, device: device(), state: copy.state, got: copy.got });
		setOffline(false);
		if (taken) return lost(id, taken);
		const latest = copies.get(id);
		if (!latest) return;
		// More may have changed while this was being sent
		again = latest.state !== copy.state;
		const known = joined.filter(j => j.member && !app.S.members?.some(m => m.id === j.member));
		if (known.length && here(copy)) app.S.members = [...app.S.members ?? [], ...known.map(({ name, member }) => ({ id: member, name }))];
		const saved = { ...latest, state: joined.length ? linkPlayers(latest.state, joined) : latest.state, unsaved: again, got: latest.got?.filter(x => !copy.got?.includes(x)) };
		keep(saved);
		if (live?.id === id) live = saved;
		if (app.S.offline) await reload();
	} catch (err) {
		if (!err.status) setOffline(true);
		else if (err.status === 404) drop(id);
		// If another group is open now, it's sent once this one is open again
		if (err.status && err.status !== 412) toast(err.message);
	} finally {
		sending.delete(id);
	}
	if (again) push(id);
}
const pushAll = () => { for (const id of copies.keys()) push(id); };

async function reload() {
	app.S = await api('me');
	app.render();
}

/* ---------- loading ---------- */
/* Look at a hosted session. This phone's own copy shows at once. */
export async function show(id) {
	app.hosting = id;
	const copy = copies.get(id);
	live = copy && here(copy) ? copy : null;
	app.render();
	scrollTo(0, 0);
	await check();
}

let checking = false;
export async function check() {
	const id = app.hosting;
	if (!id || checking) return;
	checking = true;
	try {
		const now = shown(), version = now && !now.mine && now.state ? now.version : '';
		const got = await api(`hosted?${new URLSearchParams({ id, device: device(), version })}`);
		setOffline(false);
		if (app.hosting !== id) return;
		const copy = copies.get(id);
		if (got.mine) {
			// This phone's copy is the latest, unless it has none
			if (copy?.unsaved || sending.has(id)) return void push(id);
			live = { ...got, unsaved: false, at: Date.now() };
			keep(live);
			collect();
		} else {
			if (copy) {
				drop(id);
				if (organiser()) toast(`${got.host} is hosting now`);
			}
			if (!got.state) {
				live = { ...live, ...got };
				return;
			}
			live = got;
		}
		note();
		app.render();
	} catch (err) {
		if (app.hosting !== id) return;
		if (!err.status) {
			if (shown()) return setOffline(true);
			toast(err.message);
		} else {
			// A copy from another group stays until that group is open again
			if (err.status === 404 && copies.has(id) && here(copies.get(id))) drop(id);
			toast(err.message);
		}
		if (!shown()?.state || err.status === 404) {
			app.hosting = '';
			app.full = false;
			app.render();
		}
	} finally {
		checking = false;
		// Another session may have been opened meanwhile
		if (app.hosting && app.hosting !== id) check();
	}
}

/* ---------- scores from players ---------- */
/* Take in the scores that players sent. A game the host has already scored stays as it is. */
let collecting = false;
async function collect() {
	const id = live.id;
	if (collecting || live.unsaved || sending.has(id)) return;
	collecting = true;
	try {
		const { mine: still, host, scores } = await api(`hosted/scores?${new URLSearchParams({ id, device: device() })}`);
		setOffline(false);
		if (!still) return lost(id, host);
		const seen = live?.got ?? [], fresh = scores.filter(x => !seen.includes(x.id));
		if (!fresh.length || live?.id !== id || !live.mine || !quiet()) return;
		live = { ...live, state: addScores(live.state, fresh), got: [...seen, ...fresh.map(x => x.id)], unsaved: true, at: Date.now() };
		keep(live);
		app.render();
		push(id);
	} catch (err) {
		if (!err.status) setOffline(true);
		else check();
	} finally {
		collecting = false;
	}
}
/* Send a score from a player's phone. result is { a, b, score, was }, with was only for a changed score, and an empty score to clear it. Returns false if it can be tried again. */
export async function addScore(round, court, game, result) {
	const id = app.hosting;
	try {
		await api('hosted/score', { id, round, court, game, ...result });
	} catch (err) {
		toast(err.message);
		if (err.status) check();
		return err.status === 409;
	}
	if (shown()) live = { ...live, state: addScores(live.state, [{ round, court, game, ...result }]) };
	app.render();
	return true;
}

/* Host from this phone, with the latest from the server */
export async function take(id) {
	live = { ...await api('hosted/take', { id, device: device() }), unsaved: false, at: Date.now() };
	keep(live);
	collect();
}
export const forget = drop;

/* Open the last copy on this phone when the app can't reach the server. Returns false if there is none. */
export function openSaved() {
	const saved = read('host-app'), group = saved?.in?.id ?? 'first', own = [...copies.values()].filter(c => (c.group ?? 'first') === group).sort((a, b) => b.at - a.at), [copy] = own;
	if (!saved || !copy) return false;
	page.group = group;
	const hosted = own.map(c => ({ id: c.id, session: null, start: '', rounds: c.state.rounds.length, ended: !!c.state.ended, host: c.host }));
	app.S = { ...saved, role: 'organiser', names: [], sessions: [], votes: [], venues: [], hosted, offline: true };
	app.hosting = copy.id;
	live = copy;
	offline = true;
	return true;
}

/* ---------- staying up to date ---------- */
/* Nobody is partway through a form or a list, or dragging a player */
const quiet = () => !document.querySelector('dialog[open],.held') && !document.activeElement?.matches('input:not([type=checkbox]),select,textarea');
const calm = () => !document.hidden && app.S?.me && quiet();
setInterval(() => {
	if (document.hidden || !shown()) return;
	if (!live.mine) check();
	else if (quiet()) collect();
}, CHECK);
setInterval(pushAll, RETRY);
addEventListener('online', () => {
	pushAll();
	check();
});
document.addEventListener('visibilitychange', () => {
	if (document.hidden || !app.S?.me) return;
	pushAll();
	check();
});
/* The Sessions tab shows a session once someone starts hosting it */
setInterval(async () => {
	if (!calm() || app.step || app.tab !== 'sessions' || app.hosting) return;
	try {
		const next = await api('me'), was = JSON.stringify(app.S);
		if (!calm() || app.step || app.tab !== 'sessions' || app.hosting || JSON.stringify(next) === was) return;
		app.S = next;
		app.render();
	} catch {
		// The next tap says what is wrong
	}
}, LIST);
