import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DataFileError, parseDataFile } from "../src/db.js";

const flour = { id: "bread-flour", name: "Bread flour", proteinPct: 12.7, pricePer100g: 0.3 };
const recipe = {
	id: "no-knead-1",
	name: "No Knead 1",
	starterWaterFraction: 0.5,
	ingredients: [{ name: "Flour", grams: 600, role: "flour" }],
	steps: [],
	kind: "bread",
};
const bake = {
	id: "bake-1",
	recipeId: "no-knead-1",
	recipeName: "No Knead 1",
	startedAt: "2024-11-22T08:45",
	flourGrams: 600,
	hydrationPct: 71.55,
	blend: { targetProteinPct: 12, parts: [{ flourId: "bread-flour", grams: 600 }], vwgGrams: 0 },
	photoIds: [],
};
const file = (over = {}) => ({ version: 2, flours: [flour], recipes: [recipe], bakes: [bake], ...over });

test("the sample fixture is a valid data file that parses unchanged", () => {
	const sample = JSON.parse(readFileSync(new URL("fixtures/sample.json", import.meta.url), "utf8"));
	assert.deepEqual(parseDataFile(sample), sample);
	assert.ok(sample.bakes.some((b) => b.hydrationPct === undefined), "a bake with no hydration");
	assert.ok(sample.bakes.some((b) => b.recipeId === null), "a bake with no recipe");
	assert.ok(sample.recipes.some((r) => r.kind === "discard"), "a discard recipe");
	assert.ok(sample.bakes.some((b) => b.title), "a bake with a title");
	assert.ok(sample.bakes.some((b) => b.blend?.parts.every((p) => typeof p.grams === "number")), "a blend with grams");
});

test("a version 1 file is read as version 2: recipes get a kind and blends are dropped", () => {
	const v1Blend = { targetProteinPct: 12, parts: [{ flourId: "bread-flour", share: 1 }] };
	const { kind, ...v1Recipe } = recipe;
	const v1 = {
		version: 1,
		flours: [flour],
		recipes: [
			{ ...v1Recipe, blend: v1Blend },
			{ ...v1Recipe, id: "banana-bread-cc", name: "Banana Bread (CC)" },
			{ ...v1Recipe, id: "sourdough-pancake", name: "Sourdough Pancake" },
		],
		bakes: [{ ...bake, blend: { ...v1Blend, vwgGrams: 2.52 } }],
	};
	const parsed = parseDataFile(JSON.stringify(v1));
	assert.equal(parsed.version, 2);
	assert.deepEqual(parsed.recipes.map((r) => [r.id, r.kind]), [
		["no-knead-1", "bread"],
		["banana-bread-cc", "discard"],
		["sourdough-pancake", "discard"],
	]);
	assert.equal(parsed.recipes[0].blend, undefined);
	assert.equal(parsed.bakes[0].blend, undefined);
	assert.equal(parsed.bakes[0].flourGrams, 600);
});

test("a bake keeps its title and its blend weights", () => {
	const [parsed] = parseDataFile(file({ bakes: [{ ...bake, title: "Jalapeno cheddar" }] })).bakes;
	assert.equal(parsed.title, "Jalapeno cheddar");
	assert.deepEqual(parsed.blend.parts, [{ flourId: "bread-flour", grams: 600 }]);
});

test("a valid file round-trips unchanged", () => {
	assert.deepEqual(parseDataFile(JSON.stringify(file())), file());
});

test("a bake with no hydration is accepted and keeps it blank", () => {
	for (const hydrationPct of [undefined, null, ""]) {
		const [parsed] = parseDataFile(file({ bakes: [{ ...bake, hydrationPct }] })).bakes;
		assert.equal(parsed.hydrationPct, undefined);
	}
});

test("a bake with no recipe tab has a null recipeId", () => {
	const [parsed] = parseDataFile(file({ bakes: [{ ...bake, recipeId: null }] })).bakes;
	assert.equal(parsed.recipeId, null);
});

test("date-only start times from the old log are accepted", () => {
	const [parsed] = parseDataFile(file({ bakes: [{ ...bake, startedAt: "2024-11-22" }] })).bakes;
	assert.equal(parsed.startedAt, "2024-11-22");
});

test("bad data is rejected with a DataFileError that names the field", () => {
	const cases = [
		[{ version: 3 }, /version/],
		[{ recipes: [{ ...recipe, kind: undefined }] }, /recipes\[0\]\.kind/],
		[{ recipes: [{ ...recipe, kind: "cake" }] }, /recipes\[0\]\.kind/],
		[{ bakes: [{ ...bake, blend: { targetProteinPct: 12, parts: [{ flourId: "bread-flour", share: 1 }], vwgGrams: 0 } }] }, /bakes\[0\]\.blend\.parts\[0\]\.grams/],
		[{ recipes: [{ ...recipe, ingredients: [{ name: "Flour", grams: 600, role: "flower" }] }] }, /recipes\[0\]\.ingredients\[0\]\.role/],
		[{ bakes: [{ ...bake, rating: 6 }] }, /bakes\[0\]\.rating/],
		[{ bakes: [{ ...bake, startedAt: "22/11/2024" }] }, /bakes\[0\]\.startedAt/],
		[{ flours: [flour, flour] }, /flours has the id "bread-flour" twice/],
	];
	for (const [over, message] of cases) {
		assert.throws(() => parseDataFile(file(over)), (err) => err instanceof DataFileError && message.test(err.message));
	}
	assert.throws(() => parseDataFile("{not json"), DataFileError);
});
