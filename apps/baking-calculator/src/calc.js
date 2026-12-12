// Pure baking maths. No DOM, no storage. Percent fields hold percent numbers (65 means 65%).

export const DEFAULT_VWG_PROTEIN_PCT = 75;

const sumGrams = (ingredients, role) =>
	ingredients.reduce((total, i) => (i.role === role ? total + i.grams : total), 0);

export function recipeFlourGrams(ingredients) {
	return sumGrams(ingredients, "flour");
}

export function scaleIngredients(ingredients, desiredFlour) {
	const recipeFlour = recipeFlourGrams(ingredients);
	const factor = recipeFlour > 0 ? desiredFlour / recipeFlour : 1;
	return ingredients.map((i) => ({ ...i, grams: i.grams * factor }));
}

export function hydration(ingredients, starterWaterFraction) {
	const starter = sumGrams(ingredients, "starter");
	const totalFlour = recipeFlourGrams(ingredients) + starter * (1 - starterWaterFraction);
	const totalWater = sumGrams(ingredients, "water") + starter * starterWaterFraction;
	return { totalFlour, totalWater, pct: totalFlour > 0 ? (totalWater / totalFlour) * 100 : 0 };
}

export function waterForHydration(ingredients, starterWaterFraction, targetPct) {
	const { totalFlour } = hydration(ingredients, starterWaterFraction);
	const starterWater = sumGrams(ingredients, "starter") * starterWaterFraction;
	return Math.max(0, (totalFlour * targetPct) / 100 - starterWater);
}

// Rescales the water lines so the dough hits targetPct. Recipes with no water line are returned as they are.
export function withTargetHydration(ingredients, starterWaterFraction, targetPct) {
	const water = sumGrams(ingredients, "water");
	if (water === 0) return ingredients;
	const factor = waterForHydration(ingredients, starterWaterFraction, targetPct) / water;
	return ingredients.map((i) => (i.role === "water" ? { ...i, grams: i.grams * factor } : i));
}

// As in the sheet, VWG takes its place inside the total you type. 0 when the blend already meets the target.
// A target at or above VWG's own protein would need more VWG than the total, so the total caps it.
export function vwgGrams({ totalGrams, blendPct, targetPct, vwgPct = DEFAULT_VWG_PROTEIN_PCT }) {
	if (targetPct <= blendPct || vwgPct <= blendPct) return 0;
	return Math.min(totalGrams, (totalGrams * (targetPct - blendPct)) / (vwgPct - blendPct));
}

export function cost(lines) {
	return lines.reduce((total, l) => total + (l.grams * l.pricePer100g) / 100, 0);
}

// The vital wheat gluten flour, if the flour list has one.
export function findVwg(flours) {
	return flours.find((f) => f.id === "vital-wheat-gluten" || /wheat gluten/i.test(f.name));
}

// Every flour you can put in a blend. VWG is worked out, never typed.
export function blendFlours(flours) {
	const vwg = findVwg(flours);
	return flours.filter((f) => f !== vwg);
}

// The flours a new blend starts with, found by name. Each has a short label for the blend rows and the ingredient list.
const BASE_FLOURS = [
	{ label: "White flour", match: /white/i },
	{ label: "Wholemeal flour", match: /wholemeal|whole ?wheat/i },
	{ label: "Rye flour", match: /\brye\b/i },
];

export function shortFlourName(flour) {
	return BASE_FLOURS.find((b) => b.match.test(flour.name))?.label ?? flour.name;
}

// The total you type stays fixed. VWG lifts the blend to the target, and each flour shrinks by the same factor
// to make room for it, so parts[].grams are the weights that go in the bowl.
export function blendPlan({ parts, targetProteinPct }, flours) {
	const byId = new Map(flours.map((f) => [f.id, f]));
	const totalGrams = parts.reduce((t, p) => t + p.grams, 0);
	const blendPct = totalGrams > 0 ? parts.reduce((t, p) => t + p.grams * byId.get(p.flourId).proteinPct, 0) / totalGrams : 0;
	const vwgFlour = findVwg(flours);
	const vwg = vwgGrams({ totalGrams, blendPct, targetPct: targetProteinPct, vwgPct: vwgFlour?.proteinPct });
	const shrink = totalGrams > 0 ? (totalGrams - vwg) / totalGrams : 0;
	const lines = parts.map((p) => {
		const flour = byId.get(p.flourId);
		return { flourId: p.flourId, name: shortFlourName(flour), grams: p.grams * shrink, pricePer100g: flour.pricePer100g };
	});
	const totalCost = cost([...lines, { grams: vwg, pricePer100g: vwgFlour?.pricePer100g ?? 0 }]);
	return { totalGrams, blendPct, vwgGrams: vwg, parts: lines, cost: totalCost, pricePer100g: totalGrams > 0 ? (totalCost / totalGrams) * 100 : 0 };
}

export const DEFAULT_PROTEIN_PCT = 12;

// A bread recipe is planned as a blend when there is a flour to blend. Otherwise it scales by flour weight, as a
// discard recipe does.
export function usesBlend(recipe, flours) {
	return recipe.kind === "bread" && blendFlours(flours).length > 0;
}

// What the Recipe screen opens with. Each value comes from the recipe's draft (what you last typed on this phone),
// else its most recent bake, else the recipe's defaults: white flour at the recipe's flour total, wholemeal and rye
// at 0 g, 12% protein and the recipe's own hydration. A bake from the old log has no blend, so its flour weight goes
// to white flour. Bread gives { parts, targetProteinPct, targetHydrationPct }, discard gives { flourGrams }.
export function startingValues(recipe, { draft, lastBake } = {}, flours) {
	const bakeFlour = lastBake?.flourGrams ?? recipeFlourGrams(recipe.ingredients);
	if (!usesBlend(recipe, flours)) return { flourGrams: draft?.flourGrams ?? bakeFlour };
	const usable = blendFlours(flours);
	const known = new Set(usable.map((f) => f.id));
	const keep = (parts) => parts?.filter((p) => known.has(p.flourId)).map((p) => ({ ...p })) ?? [];
	const base = BASE_FLOURS.map((b) => usable.find((f) => b.match.test(f.name))).filter(Boolean);
	const fresh = (base.length ? base : usable.slice(0, 1)).map((f, i) => ({ flourId: f.id, grams: i === 0 ? bakeFlour : 0 }));
	const parts = [keep(draft?.parts), keep(lastBake?.blend?.parts)].find((p) => p.length) ?? fresh;
	return {
		parts,
		targetProteinPct: draft?.targetProteinPct ?? lastBake?.blend?.targetProteinPct ?? DEFAULT_PROTEIN_PCT,
		targetHydrationPct: draft?.targetHydrationPct ?? lastBake?.hydrationPct ?? hydration(recipe.ingredients, recipe.starterWaterFraction).pct,
	};
}

// A bread recipe made with a blend. Its flour lines become one line per blend flour, then VWG, at the place of
// the first flour line. Each of these mix lines carries runningTotal, the bowl's weight once it is in. Everything
// else scales by the typed total, and the water is set for the target hydration, counting the starter and the VWG.
// split lists the recipe's own flour lines, scaled, when it has more than one.
export function breadDough(recipe, { parts, targetProteinPct, targetHydrationPct }, flours) {
	const plan = blendPlan({ parts, targetProteinPct }, flours);
	return { plan, ...mixDough(recipe, plan, targetHydrationPct) };
}

function mixDough(recipe, { totalGrams, parts, vwgGrams }, targetHydrationPct) {
	const scaled = scaleIngredients(recipe.ingredients, totalGrams);
	const mixLines = parts.filter((p) => p.grams > 0).map((p) => ({ name: p.name, grams: p.grams }));
	if (vwgGrams > 0) mixLines.push({ name: "Vital wheat gluten", grams: vwgGrams });
	let bowl = 0;
	const mix = mixLines.map((l) => ({ ...l, role: "flour", mix: true, runningTotal: (bowl += l.grams) }));
	const at = Math.max(0, scaled.findIndex((i) => i.role === "flour"));
	const others = scaled.filter((i) => i.role !== "flour");
	const ingredients = [...others.slice(0, at), ...mix, ...others.slice(at)];
	const flourLines = scaled.filter((i) => i.role === "flour");
	return {
		ingredients: targetHydrationPct == null ? ingredients : withTargetHydration(ingredients, recipe.starterWaterFraction, targetHydrationPct),
		split: flourLines.length > 1 ? flourLines : [],
	};
}

// A bake's blend as it went in the bowl, from the bake's own snapshot: each typed weight shrinks by the VWG the bake
// saved, so a flour's protein edited later does not change it. sharePct is the flour's part of the typed total.
// Zero-gram flours are left out.
export function bakePlan({ parts, vwgGrams }, flours) {
	const byId = new Map(flours.map((f) => [f.id, f]));
	const totalGrams = parts.reduce((t, p) => t + p.grams, 0);
	const shrink = totalGrams > 0 ? (totalGrams - vwgGrams) / totalGrams : 0;
	const lines = parts
		.filter((p) => p.grams > 0)
		.map((p) => {
			const flour = byId.get(p.flourId);
			return { name: flour ? shortFlourName(flour) : p.flourId, grams: p.grams * shrink, sharePct: (p.grams / totalGrams) * 100 };
		});
	return { totalGrams, vwgGrams, parts: lines };
}

// A bake's scaled ingredients, from its recipe and its snapshot. A blend bake puts its flours and VWG in place of the
// flour lines, as the Recipe screen does. A bake with no blend scales by its flour weight. Both set the water for the
// bake's hydration when it has one.
export function bakeIngredients(recipe, bake, flours) {
	if (bake.blend) return mixDough(recipe, bakePlan(bake.blend, flours), bake.hydrationPct).ingredients;
	const scaled = scaleIngredients(recipe.ingredients, bake.flourGrams);
	return bake.hydrationPct == null ? scaled : withTargetHydration(scaled, recipe.starterWaterFraction, bake.hydrationPct);
}

export function vitaminCRange(flourGrams) {
	return { minGrams: (flourGrams / 1000) * 0.02, maxGrams: (flourGrams / 1000) * 0.2 };
}

export function round(value, step = 1) {
	const decimals = Math.max(0, -Math.floor(Math.log10(step)));
	return Number((Math.round(value / step) * step).toFixed(decimals));
}

// The import marks amounts that are not grams with a note such as "amount in tsp" or "amount is a count".
const UNIT_NOTE = /;?\s*amount (?:in (\w+)|is a count)/i;

// "g", another unit such as "tsp", or "" for a count.
export function amountUnit(ingredient) {
	const match = ingredient.note?.match(UNIT_NOTE);
	return match ? (match[1] ?? "") : "g";
}

// The ingredient's note without the unit marker, or "" when nothing else is left.
export function noteText(ingredient) {
	return (ingredient.note ?? "").replace(UNIT_NOTE, "").trim();
}

// Spoons, ml and counts keep two decimals, so 1/4 tsp stays 0.25. So do the blend's flours and VWG, which you weigh
// into one bowl. Salt and yeast in grams to 0.1 g. Other lines to 1 g.
export function amountStep(ingredient) {
	if (ingredient.mix || amountUnit(ingredient) !== "g") return 0.01;
	return ingredient.role === "salt" || /yeast/i.test(ingredient.name) ? 0.1 : 1;
}

export function roundIngredient(ingredient) {
	return round(ingredient.grams, amountStep(ingredient));
}
