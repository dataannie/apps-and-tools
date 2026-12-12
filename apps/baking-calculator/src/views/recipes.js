import { hydration, recipeFlourGrams } from "../calc.js";
import { getAll } from "../db.js";
import { fmtGrams, fmtPct, h } from "../ui.js";

export default async function recipesView() {
	const recipes = (await getAll("recipes")).sort((a, b) => a.name.localeCompare(b.name));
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
	const list = h("ul", { class: "list" });
	const search = h("input", {
		type: "search",
		class: "search",
		placeholder: "Search recipes",
		"aria-label": "Search recipes",
		autocomplete: "off",
		oninput: () => draw(search.value.trim().toLowerCase()),
	});

	function row(recipe) {
		const flour = recipeFlourGrams(recipe.ingredients);
		const meta = [flour > 0 && `${fmtGrams(flour)} flour`, flour > 0 && fmtPct(hydration(recipe.ingredients, recipe.starterWaterFraction).pct)];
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

	function draw(query) {
		const shown = recipes.filter((r) => r.name.toLowerCase().includes(query));
		list.replaceChildren(...(shown.length ? shown.map(row) : [h("li", { class: "empty" }, "No recipe matches that search.")]));
	}

	draw("");
	return { title: "Recipes", body: h("div", {}, search, list) };
}
