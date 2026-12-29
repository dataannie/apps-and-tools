import { esc } from './ui.js';
import { app } from './state.js';
import { sortedBy } from './ranks.js';

/* What both sides of the Stats tab share. sort is each table's order. */
const sort = { games: { key: 'games', down: true }, pairs: { key: 'partner', down: true }, people: { key: 'games', down: true } };

export const signed = (n, digits = 0) => {
	const text = Math.abs(n).toFixed(digits);
	return +text ? `<span class="${n > 0 ? 'up' : 'hot'}">${n > 0 ? '+' : '−'}${text}</span>` : text;
};
export const record = (t, ties = t.tied) => `${t.won}–${t.lost}${ties ? `–${t.tied}` : ''}`;
export const option = (value, text, now) => `<option value="${esc(value)}" ${value === now ? 'selected' : ''}>${esc(text)}</option>`;
export const GAMES = 'Games (by order of play)';
export const result = score => (score ? `<b class="nowrap">${score.map(Number).join('–')}</b>` : '<span class="hint nowrap">No score</span>');
export const tile = (n, text) => `<div><dt>${text}</dt><dd>${n}</dd></div>`;

/* A card that opens and closes by its heading. The phone remembers each one, and open is how it starts. now is whether it's open, for a page that decides. note goes beside the heading. */
const kept = () => JSON.parse(localStorage.getItem('stats-open') ?? '{}');
export const isOpen = (id, open = false) => kept()[id] ?? open;
export const section = (id, name, body, { open = false, look = '', note = '', now = isOpen(id, open) } = {}) =>
	`<details class="card ${look}" data-section="${id}" ${now ? 'open' : ''}><summary><h2>${name}</h2>${note}</summary><div class="stack">${body}</div></details>`;
// The page can be drawn again before a toggle event arrives, so go by the tap
document.addEventListener('click', e => {
	const box = e.target.closest('summary')?.parentElement, id = box?.dataset.section;
	if (id) localStorage.setItem('stats-open', JSON.stringify({ ...kept(), [id]: !box.open }));
});

/* A table whose headings sort it. columns has each one's heading, and cells how to show the ones that aren't plain numbers. */
export function table(id, columns, rows, cells = {}) {
	const { key, down } = sort[id], list = Object.entries(columns);
	return `<div class="scroll"><table><thead><tr>${list.map(([col, text]) => `<th scope="col" ${key === col ? `aria-sort="${down ? 'descending' : 'ascending'}"` : ''}><button type="button" class="${key === col ? 'by' : ''}" data-a="statsSort" data-i="${id}:${col}">${text}${key === col ? `<span aria-hidden="true"> ${down ? '▾' : '▴'}</span>` : ''}</button></th>`).join('')}</tr></thead>
		<tbody>${sortedBy(rows, sort[id]).map(row => `<tr><th scope="row">${esc(row.name)}</th>${list.slice(1).map(([col]) => `<td>${cells[col]?.(row) ?? row[col]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export const actions = {
	statsSort: at => {
		const [id, key] = at.split(':'), now = sort[id];
		sort[id] = { key, down: now.key === key ? !now.down : key !== 'name' };
		app.render();
	},
};
