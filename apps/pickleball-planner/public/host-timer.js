import { $, btn, toast } from './ui.js';
import { app } from './state.js';
import { label } from './icons.js';
import { number, openForm, values } from './form.js';
import { commit, mine, shown } from './host-store.js';
import { pauseTimer, resetTimer, setMinutes, showLeft, startTimer, timeLeft } from './rounds.js';

/* The countdown for a round. It rings a bell at zero, on the hosting phone and on any phone in full screen.
   A phone can only ring while the app is open on its screen, so the screen stays on while the timer runs. */
const running = t => t.ends > Date.now();

export const clock = s => `<b class="clock ${s.timer.ends && !running(s.timer) ? 'hot' : ''}" data-clock role="timer">${showLeft(timeLeft(s.timer))}</b>`;
/* small leaves the words off the Start, Pause and Reset buttons */
export const timerButtons = (s, small) => `${running(s.timer) ? btn('timerPause', label('pause', small ? '' : 'Pause'), 'on', '', 'Pause the timer') : btn('timerStart', label('start', small ? '' : 'Start'), '', '', 'Start the timer')}${btn('timerReset', label('reset', small ? '' : 'Reset'), '', '', 'Reset the timer')}${btn('timerSet', label('time', `${s.timer.minutes} min`), '', '', `${s.timer.minutes} minutes. Change it`)}`;
export const timerRow = s => `<div class="timer">${clock(s)}${timerButtons(s)}</div>`;

/* ---------- the bell ---------- */
let audio;
/* Phones only allow sound after a tap */
function wake() {
	const Audio = window.AudioContext ?? window.webkitAudioContext;
	if (!Audio) return;
	// Ring even when an iPhone's silent switch is on
	if (navigator.audioSession) navigator.audioSession.type = 'playback';
	audio ??= new Audio();
	if (audio.state !== 'running') audio.resume().catch(() => {});
}
/* The parts of a hand bell's note: how high each one is, how loud, and how long it lasts in seconds */
const PARTS = [[0.5, 0.25, 0.9], [1, 1, 0.8], [1.19, 0.45, 0.6], [1.5, 0.3, 0.5], [2, 0.6, 0.45], [2.67, 0.35, 0.3], [4.1, 0.25, 0.2], [5.4, 0.15, 0.12]];
/* Someone swinging a hand bell for about 2 seconds, with the clapper hitting each side in turn */
export function ring(ctx) {
	const out = ctx.createDynamicsCompressor(), loud = ctx.createGain(), from = ctx.currentTime + 0.05;
	loud.gain.setValueAtTime(0.9, from);
	loud.gain.setValueAtTime(0.9, from + 1.7);
	loud.gain.linearRampToValueAtTime(0, from + 2.1);
	out.connect(loud).connect(ctx.destination);
	for (let hit = 0; hit < 8; hit++) for (const [high, level, lasts] of PARTS) {
		const tone = ctx.createOscillator(), gain = ctx.createGain(), when = from + hit * 0.22;
		tone.frequency.value = (hit % 2 ? 1240 : 1175) * high;
		gain.gain.setValueAtTime(0, when);
		gain.gain.linearRampToValueAtTime(level * 0.4, when + 0.004);
		gain.gain.exponentialRampToValueAtTime(0.0005, when + lasts);
		tone.connect(gain).connect(out);
		tone.start(when);
		tone.stop(when + lasts);
	}
}

let rung = +localStorage.getItem('rung');
const LATE = 5000;
export function tick() {
	const t = shown()?.state?.timer;
	if (!t) return stay();
	const left = timeLeft(t);
	for (const el of document.querySelectorAll('[data-clock]')) el.textContent = showLeft(left);
	if (t.ends && !left && rung !== t.ends) {
		rung = t.ends;
		localStorage.setItem('rung', rung);
		// Opening the app long after the end doesn't ring
		if ((mine() || app.full) && Date.now() - t.ends < LATE) {
			// A paused one would ring late, when it starts again
			if (audio?.state === 'running') ring(audio);
			navigator.vibrate?.([400, 100, 400, 100, 400, 100, 500]);
			toast("Time's up");
			app.render();
		}
	}
	stay();
}
setInterval(tick, 250);
// Only when it might ring, as it can pause music playing on the phone
const mightRing = () => !!app.hosting && (app.full || (!!mine() && running(mine().timer)));
document.addEventListener('click', () => { if (mightRing()) wake(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && audio && mightRing()) wake(); });

/* ---------- keeping the screen on ---------- */
let lock = null, asking = false;
async function stay() {
	const t = shown()?.state?.timer, want = !document.hidden && !!app.hosting && (app.full || (!!mine() && !!t && running(t)));
	if (asking || !navigator.wakeLock || want === !!lock) return;
	asking = true;
	try {
		if (want) {
			lock = await navigator.wakeLock.request('screen');
			lock.addEventListener('release', () => { lock = null; });
		} else await lock.release();
	} catch {
		// The phone can refuse, such as when its battery is low
	} finally {
		// Wait before asking again
		setTimeout(() => { asking = false; }, 5000);
	}
}

export const actions = {
	timerStart: () => {
		wake();
		commit(startTimer);
	},
	timerPause: () => commit(pauseTimer),
	timerReset: () => commit(resetTimer),
	timerSet: () => openForm('timer', 'Round length', number('minutes', 'Minutes', mine().timer.minutes, 'numeric')),
};
export const forms = {
	timer: () => {
		const minutes = Number(values().minutes);
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > 99) return toast('Use 1 to 99');
		commit(setMinutes, minutes);
		$('form').close();
	},
};
