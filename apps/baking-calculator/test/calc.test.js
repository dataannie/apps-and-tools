import { test } from "node:test";
import assert from "node:assert/strict";
import {
	amountUnit,
	blendPlan,
	bakeIngredients,
	bakePlan,
	breadDough,
	cost,
	hydration,
	noteText,
	round,
	roundIngredient,
	scaleIngredients,
	shortFlourName,
	startingValues,
	vitaminCRange,
	vwgGrams,
	waterForHydration,
	withTargetHydration,
} from "../src/calc.js";

const noKnead1 = [
	{ name: "Flour", grams: 600, role: "flour" },
	{ name: "Starter", grams: 227, role: "starter" },
	{ name: "Water", grams: 397, role: "water" },
	{ name: "Salt", grams: 18, role: "salt" },
	{ name: "Honey", grams: 2, role: "other" },
];
const s = 0.5;

const flours = [
	{ id: "plain-flour", name: "Plain flour", proteinPct: 10.5, pricePer100g: 0.2 },
	{ id: "bread-flour", name: "Bread flour", proteinPct: 12.7, pricePer100g: 0.3 },
	{ id: "vital-wheat-gluten", name: "Vital wheat gluten", proteinPct: 75, pricePer100g: 2 },
];

const shopFlours = [
	{ id: "ww-white", name: "Strong White Bread Flour", proteinPct: 10.1, pricePer100g: 0.14 },
	{ id: "ww-wholemeal", name: "Stoneground Wholemeal", proteinPct: 12.7, pricePer100g: 0.225 },
	{ id: "bulk-rye", name: "Dark Rye", proteinPct: 13, pricePer100g: 0.9 },
	{ id: "oats", name: "Oats", proteinPct: 13.1, pricePer100g: 0.21 },
	{ id: "vital-wheat-gluten", name: "Vital Wheat Gluten", proteinPct: 75, pricePer100g: 1.5 },
];
const gramsOf = (ingredients, name) => roundIngredient(ingredients.find((i) => i.name === name));

test("true hydration of No Knead 1 matches the sheet", () => {
	const h = hydration(noKnead1, s);
	assert.equal(h.totalFlour, 713.5);
	assert.equal(h.totalWater, 510.5);
	assert.equal(round(h.pct, 0.01), 71.55);
});

test("water for 75% hydration is 421.6 g", () => {
	assert.equal(round(waterForHydration(noKnead1, s, 75), 0.1), 421.6);
});

test("scaling No Knead 1 to 400 g flour scales every line by flour weight", () => {
	const scaled = scaleIngredients(noKnead1, 400);
	assert.equal(gramsOf(scaled, "Flour"), 400);
	assert.equal(gramsOf(scaled, "Starter"), 151);
	assert.equal(gramsOf(scaled, "Water"), 265);
	assert.equal(gramsOf(scaled, "Salt"), 12);
	assert.equal(gramsOf(scaled, "Honey"), 1);
});

test("scale factor uses the flour line only, not the flour inside the starter", () => {
	const scaled = scaleIngredients(noKnead1, 1200);
	assert.equal(gramsOf(scaled, "Starter"), 454);
});

test("a recipe with no flour line is left unscaled", () => {
	const glaze = [{ name: "Sugar", grams: 100, role: "other" }];
	assert.deepEqual(scaleIngredients(glaze, 400), glaze);
});

test("salt and yeast round to 0.1 g, other lines to 1 g", () => {
	assert.equal(roundIngredient({ name: "Salt", grams: 8.04, role: "salt" }), 8);
	assert.equal(roundIngredient({ name: "Salt", grams: 8.06, role: "salt" }), 8.1);
	assert.equal(roundIngredient({ name: "Instant yeast", grams: 3.14, role: "other" }), 3.1);
	assert.equal(roundIngredient({ name: "Butter", grams: 3.6, role: "other" }), 4);
	assert.equal(roundIngredient({ name: "Water", grams: 264.67, role: "water" }), 265);
});

test("target hydration rescales the water so the dough hits the target", () => {
	const dough = withTargetHydration(noKnead1, s, 75);
	assert.equal(round(dough.find((i) => i.role === "water").grams, 0.1), 421.6);
	assert.equal(round(hydration(dough, s).pct, 0.01), 75);
	assert.equal(dough.find((i) => i.role === "starter").grams, 227);
});

test("target hydration spreads the change across several water lines", () => {
	const twoWaters = [
		{ name: "Flour", grams: 1000, role: "flour" },
		{ name: "Water", grams: 600, role: "water" },
		{ name: "Bassinage", grams: 100, role: "water" },
	];
	const dough = withTargetHydration(twoWaters, 0, 80);
	assert.equal(round(hydration(dough, 0).pct, 0.01), 80);
	assert.equal(round(dough[1].grams), 686);
	assert.equal(round(dough[2].grams), 114);
});

test("a stiff starter adds more flour than water", () => {
	const stiff = [
		{ name: "Flour", grams: 600, role: "flour" },
		{ name: "Starter", grams: 300, role: "starter" },
		{ name: "Water", grams: 400, role: "water" },
	];
	const h = hydration(stiff, 1 / 3);
	assert.equal(round(h.totalFlour, 0.01), 800);
	assert.equal(round(h.totalWater, 0.01), 500);
	assert.equal(round(h.pct, 0.01), 62.5);
});

test("hydration with no starter is water over flour", () => {
	const yeasted = [
		{ name: "Flour", grams: 500, role: "flour" },
		{ name: "Water", grams: 325, role: "water" },
	];
	assert.equal(hydration(yeasted, 0).pct, 65);
});

test("VWG for 400 g at 11.6% to reach 12% is 2.52 g, inside the 400 g", () => {
	const vwg = vwgGrams({ totalGrams: 400, blendPct: 11.6, targetPct: 12, vwgPct: 75 });
	assert.equal(round(vwg, 0.01), 2.52);
	assert.equal(round(((400 - vwg) * 11.6 + vwg * 75) / 400, 0.001), 12, "the 400 g, VWG included, is 12% protein");
});

test("no VWG is added when the blend already meets the target", () => {
	assert.equal(vwgGrams({ totalGrams: 400, blendPct: 12.5, targetPct: 12, vwgPct: 75 }), 0);
	assert.equal(vwgGrams({ totalGrams: 400, blendPct: 12, targetPct: 12, vwgPct: 75 }), 0);
});

// The sheet's check: 175 g white at 10.1%, 175 g wholemeal at 12.7% and 50 g rye at 13% is 400 g at 11.6%.
const sheetBlend = {
	targetProteinPct: 12,
	parts: [
		{ flourId: "ww-white", grams: 175 },
		{ flourId: "ww-wholemeal", grams: 175 },
		{ flourId: "bulk-rye", grams: 50 },
	],
};

test("the sheet's blend at 12% keeps its 400 g: 173.90 g, 173.90 g and 49.68 g of flour and 2.52 g of VWG", () => {
	const plan = blendPlan(sheetBlend, shopFlours);
	assert.equal(plan.totalGrams, 400);
	assert.equal(round(plan.blendPct, 0.01), 11.6);
	assert.deepEqual(plan.parts.map((p) => round(p.grams, 0.01)), [173.9, 173.9, 49.68]);
	assert.equal(round(plan.vwgGrams, 0.01), 2.52);
	assert.equal(round(plan.parts.reduce((t, p) => t + p.grams, 0) + plan.vwgGrams, 0.001), 400);
	// (173.90 × 0.14 + 173.90 × 0.225 + 49.68 × 0.9 + 2.52 × 1.5) / 100
	assert.equal(round(plan.cost, 0.01), 1.12);
	assert.equal(round(plan.pricePer100g, 0.01), 0.28);
});

const levainRecipe = {
	starterWaterFraction: 0.5,
	ingredients: [
		{ name: "Flour (levain)", grams: 100, role: "flour" },
		{ name: "Starter", grams: 50, role: "starter" },
		{ name: "Flour", grams: 400, role: "flour" },
		{ name: "Water", grams: 350, role: "water" },
		{ name: "Salt", grams: 10, role: "salt" },
	],
};

test("a blend replaces every flour line with its flours and VWG, each with the bowl's running total", () => {
	const d = breadDough(levainRecipe, { ...sheetBlend, targetHydrationPct: 75 }, shopFlours);
	assert.deepEqual(
		d.ingredients.map((i) => [i.name, roundIngredient(i)]),
		[
			["White flour", 173.9],
			["Wholemeal flour", 173.9],
			["Rye flour", 49.68],
			["Vital wheat gluten", 2.52],
			["Starter", 40],
			["Water", 295],
			["Salt", 8],
		],
	);
	assert.deepEqual(d.ingredients.filter((i) => i.mix).map((i) => round(i.runningTotal, 0.01)), [173.9, 347.79, 397.48, 400]);
	// The typed 400 g scales the recipe by 0.8. Water: (400 g flour and VWG + 20 g flour in the starter) × 75%, less the starter's 20 g water.
	assert.equal(round(hydration(d.ingredients, 0.5).pct, 0.01), 75);
	assert.deepEqual(
		d.split.map((i) => [i.name, i.grams]),
		[
			["Flour (levain)", 80],
			["Flour", 320],
		],
	);
});

test("a blend leaves out 0 g flours, adds no VWG line when it meets the target, and has no split for one flour line", () => {
	const parts = [
		{ flourId: "bread-flour", grams: 600 },
		{ flourId: "plain-flour", grams: 0 },
	];
	const d = breadDough({ starterWaterFraction: s, ingredients: noKnead1 }, { parts, targetProteinPct: 12, targetHydrationPct: 71.55 }, flours);
	assert.deepEqual(d.ingredients.map((i) => i.name), ["Bread flour", "Starter", "Water", "Salt", "Honey"]);
	assert.equal(gramsOf(d.ingredients, "Water"), 397);
	assert.deepEqual(d.split, []);
});

test("a discard recipe scales every line by its flour weight", () => {
	const pancake = [
		{ name: "Flour", grams: 240, role: "flour" },
		{ name: "Starter", grams: 200, role: "starter" },
		{ name: "Buttermilk", grams: 300, role: "other" },
		{ name: "Eggs", grams: 2, role: "other", note: "amount is a count" },
	];
	assert.deepEqual(scaleIngredients(pancake, 360).map(roundIngredient), [360, 300, 450, 3]);
});

const sourdough = { kind: "bread", starterWaterFraction: s, ingredients: noKnead1 };

test("with no bake, a blend starts as white flour at the recipe's flour, wholemeal and rye at 0 g, 12% and the recipe's hydration", () => {
	const start = startingValues(sourdough, {}, shopFlours);
	assert.deepEqual(start.parts, [
		{ flourId: "ww-white", grams: 600 },
		{ flourId: "ww-wholemeal", grams: 0 },
		{ flourId: "bulk-rye", grams: 0 },
	]);
	assert.equal(start.targetProteinPct, 12);
	assert.equal(round(start.targetHydrationPct, 0.01), 71.55);
	assert.deepEqual(shopFlours.map(shortFlourName), ["White flour", "Wholemeal flour", "Rye flour", "Oats", "Vital Wheat Gluten"]);
});

test("a blend starts from the most recent bake's blend, protein and hydration", () => {
	const lastBake = {
		flourGrams: 400,
		hydrationPct: 78,
		blend: { targetProteinPct: 13, parts: [{ flourId: "ww-wholemeal", grams: 300 }, { flourId: "oats", grams: 100 }], vwgGrams: 1 },
	};
	assert.deepEqual(startingValues(sourdough, { lastBake }, shopFlours), {
		parts: [
			{ flourId: "ww-wholemeal", grams: 300 },
			{ flourId: "oats", grams: 100 },
		],
		targetProteinPct: 13,
		targetHydrationPct: 78,
	});
});

test("a bake from the old log has no blend, so its flour weight goes to white flour", () => {
	const start = startingValues(sourdough, { lastBake: { flourGrams: 800, hydrationPct: 70 } }, shopFlours);
	assert.deepEqual(start.parts.map((p) => p.grams), [800, 0, 0]);
	assert.equal(start.targetProteinPct, 12);
	assert.equal(start.targetHydrationPct, 70);
	assert.equal(round(startingValues(sourdough, { lastBake: { flourGrams: 800 } }, shopFlours).targetHydrationPct, 0.01), 71.55);
});

test("a flour deleted since the last bake drops out of the starting blend", () => {
	const lastBake = { flourGrams: 400, blend: { targetProteinPct: 12, parts: [{ flourId: "gone", grams: 100 }, { flourId: "ww-white", grams: 300 }], vwgGrams: 0 } };
	assert.deepEqual(startingValues(sourdough, { lastBake }, shopFlours).parts, [{ flourId: "ww-white", grams: 300 }]);
});

test("starting values: the draft wins over the last bake, which wins over the recipe's defaults", () => {
	const lastBake = { flourGrams: 400, hydrationPct: 78, blend: { targetProteinPct: 13, parts: [{ flourId: "oats", grams: 400 }], vwgGrams: 1 } };
	const draft = { parts: [{ flourId: "ww-white", grams: 175 }, { flourId: "bulk-rye", grams: 50 }], targetProteinPct: 12.5, targetHydrationPct: 80 };
	const defaults = startingValues(sourdough, {}, shopFlours);
	assert.deepEqual(defaults.parts.map((p) => p.grams), [600, 0, 0]);
	assert.equal(defaults.targetProteinPct, 12);
	assert.equal(round(defaults.targetHydrationPct, 0.01), 71.55);
	assert.deepEqual(startingValues(sourdough, { lastBake }, shopFlours), { parts: [{ flourId: "oats", grams: 400 }], targetProteinPct: 13, targetHydrationPct: 78 });
	assert.deepEqual(startingValues(sourdough, { draft, lastBake }, shopFlours), draft);
	assert.deepEqual(startingValues(sourdough, { draft }, shopFlours), draft);
});

test("a draft's deleted flours drop out, and a draft with none left falls back to the last bake's blend", () => {
	const lastBake = { flourGrams: 400, blend: { targetProteinPct: 13, parts: [{ flourId: "oats", grams: 400 }], vwgGrams: 1 } };
	const draft = { parts: [{ flourId: "gone", grams: 100 }], targetProteinPct: 12.5, targetHydrationPct: 80 };
	assert.deepEqual(startingValues(sourdough, { draft, lastBake }, shopFlours), { parts: [{ flourId: "oats", grams: 400 }], targetProteinPct: 12.5, targetHydrationPct: 80 });
});

test("a discard recipe starts at its draft's flour weight, else its last bake's, else its own", () => {
	const pancake = { kind: "discard", starterWaterFraction: s, ingredients: [{ name: "Flour", grams: 240, role: "flour" }] };
	assert.deepEqual(startingValues(pancake, {}, shopFlours), { flourGrams: 240 });
	assert.deepEqual(startingValues(pancake, { lastBake: { flourGrams: 300 } }, shopFlours), { flourGrams: 300 });
	assert.deepEqual(startingValues(pancake, { draft: { flourGrams: 360 }, lastBake: { flourGrams: 300 } }, shopFlours), { flourGrams: 360 });
	// A bread recipe with no flour to blend scales by flour weight too.
	assert.deepEqual(startingValues(sourdough, { draft: { flourGrams: 500 } }, []), { flourGrams: 500 });
});

const sheetBake = {
	flourGrams: 400,
	hydrationPct: 75,
	blend: { ...sheetBlend, vwgGrams: blendPlan(sheetBlend, shopFlours).vwgGrams },
};

test("a bake's plan gives back the weighed grams and each flour's share from its own snapshot", () => {
	const plan = bakePlan(sheetBake.blend, shopFlours);
	assert.deepEqual(
		plan.parts.map((p) => [p.name, round(p.grams, 0.01), round(p.sharePct, 0.01)]),
		[
			["White flour", 173.9, 43.75],
			["Wholemeal flour", 173.9, 43.75],
			["Rye flour", 49.68, 12.5],
		],
	);
	assert.equal(round(plan.vwgGrams, 0.01), 2.52);
	// A flour's protein edited after the bake does not change what the bake used.
	const edited = shopFlours.map((f) => (f.id === "ww-white" ? { ...f, proteinPct: 13 } : f));
	assert.deepEqual(bakePlan(sheetBake.blend, edited), plan);
	assert.deepEqual(bakePlan({ parts: [{ flourId: "gone", grams: 100 }, { flourId: "ww-white", grams: 0 }], vwgGrams: 0 }, shopFlours).parts.map((p) => p.name), ["gone"]);
});

test("a blend bake's ingredients match the Recipe screen's for the same blend", () => {
	const onScreen = breadDough(sourdough, { ...sheetBlend, targetHydrationPct: 75 }, shopFlours).ingredients;
	assert.deepEqual(bakeIngredients(sourdough, sheetBake, shopFlours).map(roundIngredient), onScreen.map(roundIngredient));
	assert.equal(gramsOf(onScreen, "Water"), 281);
});

test("a bake with no blend scales by its flour weight and sets the water for its hydration when it has one", () => {
	assert.deepEqual(
		bakeIngredients(sourdough, { flourGrams: 400, hydrationPct: 75 }, shopFlours).map((i) => [i.name, roundIngredient(i)]),
		[
			["Flour", 400],
			["Starter", 151],
			["Water", 281],
			["Salt", 12],
			["Honey", 1],
		],
	);
	assert.deepEqual(bakeIngredients(sourdough, { flourGrams: 400 }, shopFlours).map(roundIngredient), scaleIngredients(noKnead1, 400).map(roundIngredient));
});

test("cost is the sum of grams times price per 100 g", () => {
	assert.equal(round(cost([{ grams: 500, pricePer100g: 0.4 }, { grams: 50, pricePer100g: 2 }]), 0.01), 3);
});

test("vitamin C range is 0.02 g to 0.2 g per kg of flour", () => {
	assert.deepEqual(vitaminCRange(1000), { minGrams: 0.02, maxGrams: 0.2 });
	const r = vitaminCRange(400);
	assert.equal(round(r.minGrams, 0.001), 0.008);
	assert.equal(round(r.maxGrams, 0.001), 0.08);
});

test("amounts the import marks as tsp, ml or a count keep their unit and two decimals", () => {
	const soda = { name: "Baking Soda (tsp)", grams: 1.5, role: "other", note: "amount in tsp" };
	const eggs = { name: "Eggs", grams: 2, role: "other", note: "amount is a count" };
	const yeast = { name: "Yeast (tsp)", grams: 2.25, role: "other", note: "1/3 flour starter can replace the yeast; amount in tsp" };
	const flour = { name: "Flour", grams: 600, role: "flour", note: "Mix with wholemeal" };
	assert.deepEqual([soda, eggs, yeast, flour].map(amountUnit), ["tsp", "", "tsp", "g"]);
	assert.deepEqual([soda, eggs, yeast, flour].map(noteText), ["", "", "1/3 flour starter can replace the yeast", "Mix with wholemeal"]);
	const salt = { name: "Sea Salt (tsp)", grams: 0.25, role: "salt", note: "amount in tsp" };
	assert.equal(roundIngredient(salt), 0.25);
	const [scaledSoda, scaledEggs] = scaleIngredients([{ name: "Flour", grams: 250, role: "flour" }, soda, eggs], 166).slice(1);
	assert.equal(roundIngredient(scaledSoda), 1);
	assert.equal(roundIngredient(scaledEggs), 1.33);
});

test("recipe flour is the sum of every flour line", () => {
	const levain = [
		{ name: "Flour (levain)", grams: 100, role: "flour" },
		{ name: "Water (levain)", grams: 100, role: "water" },
		{ name: "Flour", grams: 400, role: "flour" },
		{ name: "Water", grams: 250, role: "water" },
	];
	const scaled = scaleIngredients(levain, 1000);
	assert.deepEqual(scaled.map((i) => i.grams), [200, 200, 800, 500]);
});
