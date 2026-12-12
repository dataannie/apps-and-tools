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

export function vwgGrams({ totalGrams, blendPct, targetPct, vwgPct = DEFAULT_VWG_PROTEIN_PCT }) {
	if (targetPct <= blendPct || vwgPct <= blendPct) return 0;
	return ((targetPct - blendPct) * totalGrams) / (vwgPct - blendPct);
}

export function cost(lines) {
	return lines.reduce((total, l) => total + (l.grams * l.pricePer100g) / 100, 0);
}

// The vital wheat gluten flour, if the flour list has one.
export function findVwg(flours) {
	return flours.find((f) => f.id === "vital-wheat-gluten" || /wheat gluten/i.test(f.name));
}

// Splits totalGrams of flour into the blend's flours plus the vital wheat gluten that lifts it to the target.
export function blendPlan(blend, flours, totalGrams) {
	const byId = new Map(flours.map((f) => [f.id, f]));
	const parts = blend.parts.map((p) => ({ ...p, flour: byId.get(p.flourId) }));
	const sharesTotal = parts.reduce((t, p) => t + p.share, 0);
	const blendPct = sharesTotal > 0 ? parts.reduce((t, p) => t + p.share * p.flour.proteinPct, 0) / sharesTotal : 0;
	const vwgFlour = findVwg(flours);
	const vwgPct = vwgFlour?.proteinPct ?? DEFAULT_VWG_PROTEIN_PCT;
	const vwg = vwgGrams({ totalGrams, blendPct, targetPct: blend.targetProteinPct, vwgPct });
	const flourLines = parts.map((p) => ({
		flourId: p.flourId,
		name: p.flour.name,
		grams: sharesTotal > 0 ? ((totalGrams - vwg) * p.share) / sharesTotal : 0,
		pricePer100g: p.flour.pricePer100g,
	}));
	const totalCost = cost([...flourLines, { grams: vwg, pricePer100g: vwgFlour?.pricePer100g ?? 0 }]);
	return {
		blendPct,
		vwgPct,
		vwgGrams: vwg,
		sharesTotal,
		parts: flourLines,
		cost: totalCost,
		pricePer100g: totalGrams > 0 ? (totalCost / totalGrams) * 100 : 0,
	};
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

// Spoons, ml and counts keep two decimals, so 1/4 tsp stays 0.25. Salt and yeast in grams to 0.1 g. Other lines to 1 g.
export function amountStep(ingredient) {
	if (amountUnit(ingredient) !== "g") return 0.01;
	return ingredient.role === "salt" || /yeast/i.test(ingredient.name) ? 0.1 : 1;
}

export function roundIngredient(ingredient) {
	return round(ingredient.grams, amountStep(ingredient));
}
