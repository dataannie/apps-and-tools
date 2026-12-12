import { hydration, recipeFlourGrams } from "../calc.js";
import { getAll } from "../db.js";
import { fmtGrams, fmtPct, h } from "../ui.js";

// UI state, not data: it stays on this phone and is not in backups.
const OPENED_KEY = "bc.recipeOpened";
const SORT_KEY = "bc.recipeSort";

const openedTimes = () => JSON.parse(localStorage.getItem(OPENED_KEY) ?? "{}");

export function markOpened(recipeId) {
	localStorage.setItem(OPENED_KEY, JSON.stringify({ ...openedTimes(), [recipeId]: Date.now() }));
}

// Each sort puts the newest first. Recipes with no time sort after them, by name.
const SORTS = {
	opened: { label: "Recently opened", time: (recipe, { opened }) => opened[recipe.id] ?? 0 },
	baked: { label: "Recently baked", time: (recipe, { lastBaked }) => lastBaked.get(recipe.id) ?? "" },
	name: { label: "A to Z", time: () => 0 },
};

export default async function recipesView() {
	const [recipes, bakes] = await Promise.all([getAll("recipes"), getAll("bakes")]);
	if (!recipes.length) {
		return {
			title: "Recipes",
			body: h(
				"div",
				{ class: "empty-state" },
				h("p", {}, "No recipes yet. Load your data file with Restore in Settings."),
				h("a", { class: "button primary wide", href: "#/settings" }, "Restore data"),
			),
		};
	}
	const lastBaked = new Map();
	for (const b of bakes) if (b.recipeId && !(lastBaked.get(b.recipeId) >= b.startedAt)) lastBaked.set(b.recipeId, b.startedAt);
	const times = { opened: openedTimes(), lastBaked };
	let sort = localStorage.getItem(SORT_KEY) in SORTS ? localStorage.getItem(SORT_KEY) : "opened";

	const list = h("ul", { class: "list" });
	const search = h("input", {
		type: "search",
		class: "search",
		placeholder: "Search recipes",
		"aria-label": "Search recipes",
		autocomplete: "off",
		oninput: draw,
	});
	const sortSelect = h(
		"select",
		{
			class: "sort",
			"aria-label": "Sort recipes",
			onchange: () => {
				sort = sortSelect.value;
				localStorage.setItem(SORT_KEY, sort);
				draw();
			},
		},
		Object.entries(SORTS).map(([key, { label }]) => h("option", { value: key, selected: key === sort }, label)),
	);

	function row(recipe) {
		const flour = recipeFlourGrams(recipe.ingredients);
		const meta = [
			flour > 0 && `${fmtGrams(flour)} flour`,
			recipe.kind === "discard" ? "Discard" : flour > 0 && fmtPct(hydration(recipe.ingredients, recipe.starterWaterFraction).pct),
		];
		return h(
			"li",
			{},
			h(
				"a",
				{ class: "row", href: `#/recipe/${encodeURIComponent(recipe.id)}` },
				h("span", { class: "row-main" }, h("span", { class: "row-title" }, recipe.name), h("span", { class: "row-meta" }, meta.filter(Boolean).join(" · "))),
				h("span", { class: "chevron", "aria-hidden": "true" }, "›"),
			),
		);
	}

	function draw() {
		const query = search.value.trim().toLowerCase();
		const time = (r) => SORTS[sort].time(r, times);
		const shown = recipes
			.filter((r) => r.name.toLowerCase().includes(query))
			.sort((a, b) => (time(b) > time(a) ? 1 : time(b) < time(a) ? -1 : a.name.localeCompare(b.name)));
		list.replaceChildren(...(shown.length ? shown.map(row) : [h("li", { class: "empty" }, "No recipe matches that search.")]));
	}

	draw();
	return { title: "Recipes", body: h("div", {}, h("div", { class: "list-tools" }, search, sortSelect), list) };
}
