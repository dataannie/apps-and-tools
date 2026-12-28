import { $ } from './ui.js';

/* A list of whole numbers that scrolls, with the picked one in the middle. ROW is the height of a number in host.css. */
const ROW = 40;

/* Its value is sent under the name n. unit is shown beside the picked number. */
export const wheel = (n, label, value, min, max, unit) => `<div class="wheel"><span aria-hidden="true">${unit}</span>
	<div class="reel" tabindex="0" role="spinbutton" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}">${
	Array.from({ length: max - min + 1 }, (_, i) => `<div class="${min + i === value ? 'chosen' : ''}">${min + i}</div>`).join('')}</div>
	<input type="hidden" name="${n}" value="${value}"></div>`;

/* The number after a key is pressed, or null for any other key */
export function press(key, value, min, max) {
	const to = { ArrowUp: value - 1, ArrowDown: value + 1, PageUp: value - 5, PageDown: value + 5, Home: min, End: max }[key];
	return to === undefined ? null : Math.min(max, Math.max(min, to));
}

/* Bring the wheel in the open form to its starting number, and pick the number in the middle as it scrolls */
export function startWheel() {
	const reel = $('form').querySelector('.reel'), saved = reel.parentElement.querySelector('input'), rows = [...reel.children];
	const min = +rows[0].textContent, max = +rows.at(-1).textContent;
	const to = (value, behavior = 'instant') => reel.scrollTo({ top: (value - min) * ROW, behavior });
	const pick = () => {
		const value = Math.min(max, Math.max(min, min + Math.round(reel.scrollTop / ROW)));
		if (value === +saved.value) return;
		rows[saved.value - min].classList.remove('chosen');
		rows[value - min].classList.add('chosen');
		reel.setAttribute('aria-valuenow', value);
		saved.value = value;
	};
	to(+saved.value);
	reel.addEventListener('scroll', pick);
	reel.addEventListener('click', e => {
		if (e.target !== reel) to(+e.target.textContent, matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth');
	});
	reel.addEventListener('keydown', e => {
		if (e.key === 'Enter') return reel.closest('form').requestSubmit();
		const value = press(e.key, +saved.value, min, max);
		if (value === null) return;
		e.preventDefault();
		to(value);
		pick();
	});
}
