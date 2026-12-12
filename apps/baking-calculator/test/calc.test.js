import { test } from "node:test";
import assert from "node:assert/strict";
import {
	amountUnit,
	blendPlan,
	cost,
	hydration,
	noteText,
	round,
	roundIngredient,
	scaleIngredients,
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

test("VWG for 400 g at 11.6% to reach 12% is 2.52 g", () => {
	const vwg = vwgGrams({ totalGrams: 400, blendPct: 11.6, targetPct: 12, vwgPct: 75 });
	assert.equal(round(vwg, 0.01), 2.52);
});

test("no VWG is added when the blend already meets the target", () => {
	assert.equal(vwgGrams({ totalGrams: 400, blendPct: 12.5, targetPct: 12, vwgPct: 75 }), 0);
});

test("a 50/50 blend of 10.5% and 12.7% flour is 11.6% protein and needs 2.52 g VWG for 12%", () => {
	const blend = {
		targetProteinPct: 12,
		parts: [
			{ flourId: "plain-flour", share: 0.5 },
			{ flourId: "bread-flour", share: 0.5 },
		],
	};
	const plan = blendPlan(blend, flours, 400);
	assert.equal(round(plan.blendPct, 0.01), 11.6);
	assert.equal(round(plan.vwgGrams, 0.01), 2.52);
	const flourGrams = plan.parts.map((p) => p.grams);
	assert.equal(round(flourGrams[0], 0.01), 198.74);
	assert.equal(round(flourGrams[0] + flourGrams[1] + plan.vwgGrams, 0.001), 400);
	const expectedCost = (198.738 * 0.2 + 198.738 * 0.3 + 2.5237 * 2) / 100;
	assert.equal(round(plan.cost, 0.001), round(expectedCost, 0.001));
	assert.equal(round(plan.pricePer100g, 0.001), round((expectedCost / 400) * 100, 0.001));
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
