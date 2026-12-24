import { $, btn, toast } from './ui.js';

/* The clock face for picking a time. t is the time shown while the clock is open: h is 1 to 12, hand is the
   hand being moved ('h' or 'm'), and typing is true while the time is typed instead. */
let t = null, drag = null, done;
const two = n => String(n).padStart(2, '0');
const KEYBOARD = '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M8 16h8"/>';
const FACE = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';

/* Ask for a time, starting from one such as 18:30. pick gets the new one. */
export function openClock(value, pick) {
	const [h, m] = value.split(':').map(Number);
	t = { h: h % 12 || 12, m, pm: h >= 12, hand: 'h', typing: false };
	done = pick;
	draw();
}

function draw() {
	const part = (x, label) => t.typing
		? `<input class="digits" id="clock-${x}" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="${label}" value="${x === 'h' ? t.h : two(t.m)}">`
		: `<button type="button" class="digits" id="clock-${x}" data-a="clockHand" data-i="${x}" aria-label="${label}"></button>`;
	$('clock').innerHTML = `<h2>Select time</h2>
		<div class="time">${part('h', 'Hour')}<b>:</b>${part('m', 'Minute')}<div class="half">${btn('clockHalf', 'am', '', 'am')}${btn('clockHalf', 'pm', '', 'pm')}</div></div>
		${t.typing ? '' : `<svg id="dial" viewBox="0 0 260 260" tabindex="0" role="slider"><circle class="face" cx="130" cy="130" r="130"/><path id="hand"/>
			<circle class="tip" cx="130" cy="130" r="4"/><circle class="tip" id="tip" r="21"/><g id="numbers"></g></svg>`}
		<div class="row"><button type="button" data-a="clockType" aria-label="${t.typing ? 'Use the clock' : 'Type the time'}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${t.typing ? FACE : KEYBOARD}</svg></button>
		${btn('clockShut', 'Cancel', 'grow')}${btn('clockDone', 'OK', 'go grow')}</div>`;
	$('clock').classList.toggle('typing', t.typing);
	if (!$('clock').open) $('clock').showModal();
	paint();
	if (t.typing) $('clock-h').focus();
}

/* Show the time on the clock without replacing the face, so a drag isn't interrupted */
function paint() {
	for (const b of $('clock').querySelectorAll('[data-a=clockHalf]')) {
		const on = (b.dataset.i === 'pm') === t.pm;
		b.className = on ? 'on' : '';
		b.setAttribute('aria-pressed', on);
	}
	if (t.typing) return;
	const hours = t.hand === 'h', value = hours ? t.h : t.m, place = turn => [130 + 102 * Math.sin(turn * 2 * Math.PI), 130 - 102 * Math.cos(turn * 2 * Math.PI)];
	$('clock-h').textContent = t.h;
	$('clock-m').textContent = two(t.m);
	for (const x of ['h', 'm']) {
		$('clock-' + x).classList.toggle('chosen', t.hand === x);
		$('clock-' + x).setAttribute('aria-pressed', t.hand === x);
	}
	const [x, y] = place(value / (hours ? 12 : 60));
	$('hand').setAttribute('d', `M130 130L${x} ${y}`);
	$('tip').setAttribute('cx', x);
	$('tip').setAttribute('cy', y);
	$('numbers').innerHTML = Array.from({ length: 12 }, (_, i) => {
		const n = hours ? i || 12 : i * 5, [a, b] = place(i / 12);
		return `<text x="${a}" y="${b}" class="${n === value ? 'chosen' : ''}">${hours ? n : two(n)}</text>`;
	}).join('') + (!hours && value % 5 ? `<circle class="dot" cx="${x}" cy="${y}" r="3"/>` : '');
	const say = { 'aria-label': hours ? 'Hour' : 'Minute', 'aria-valuemin': hours ? 1 : 0, 'aria-valuemax': hours ? 12 : 59, 'aria-valuenow': value };
	for (const k in say) $('dial').setAttribute(k, say[k]);
}

/* A tap picks the nearest 5 minutes. Dragging picks any minute. */
function aim(e, any) {
	const r = $('dial').getBoundingClientRect();
	const degrees = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI + 360) % 360;
	if (t.hand === 'h') t.h = Math.round(degrees / 30) % 12 || 12;
	else t.m = any ? Math.round(degrees / 6) % 60 : (Math.round(degrees / 30) * 5) % 60;
	paint();
}

/* Keep the typed time, or say it isn't valid */
function readTyped() {
	const h = $('clock-h').value.trim(), m = $('clock-m').value.trim();
	if (!/^\d+$/.test(h) || !/^\d+$/.test(m) || h < 1 || h > 12 || m > 59) {
		toast('Enter a valid time');
		return false;
	}
	Object.assign(t, { h: +h, m: +m });
	return true;
}

function finish() {
	if (t.typing && !readTyped()) return;
	const value = `${two((t.h % 12) + (t.pm ? 12 : 0))}:${two(t.m)}`;
	$('clock').close();
	done(value);
}

export const actions = {
	clockHand: x => {
		t.hand = x;
		paint();
	},
	clockHalf: x => {
		t.pm = x === 'pm';
		paint();
	},
	clockType: () => {
		if (t.typing && !readTyped()) return;
		t.typing = !t.typing;
		t.hand = 'h';
		draw();
	},
	clockShut: () => $('clock').close(),
	clockDone: finish,
};

const clock = $('clock');
clock.addEventListener('pointerdown', e => {
	if (e.target.id !== 'dial') return;
	e.preventDefault();
	e.target.setPointerCapture(e.pointerId);
	drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
	aim(e, false);
});
clock.addEventListener('pointermove', e => {
	if (drag?.id !== e.pointerId) return;
	drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
	if (drag.moved) aim(e, true);
});
clock.addEventListener('pointerup', e => {
	if (drag?.id !== e.pointerId) return;
	drag = null;
	// The minute comes after the hour
	if (t.hand === 'h') actions.clockHand('m');
});
clock.addEventListener('pointercancel', () => (drag = null));
clock.addEventListener('keydown', e => {
	if (t.typing && e.key === 'Enter' && e.target.tagName === 'INPUT') {
		e.preventDefault();
		return finish();
	}
	const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
	if (!step || e.target.id !== 'dial') return;
	e.preventDefault();
	if (t.hand === 'h') t.h = ((t.h - 1 + step + 12) % 12) + 1;
	else t.m = (t.m + step + 60) % 60;
	paint();
});
