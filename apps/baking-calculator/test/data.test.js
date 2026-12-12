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
};
const bake = {
	id: "bake-1",
	recipeId: "no-knead-1",
	recipeName: "No Knead 1",
	startedAt: "2024-11-22T08:45",
	flourGrams: 600,
	hydrationPct: 71.55,
	photoIds: [],
};
const file = (over = {}) => ({ version: 1, flours: [flour], recipes: [recipe], bakes: [bake], ...over });

test("the sample fixture is a valid data file that parses unchanged", () => {
	const sample = JSON.parse(readFileSync(new URL("fixtures/sample.json", import.meta.url), "utf8"));
	assert.deepEqual(parseDataFile(sample), sample);
	assert.ok(sample.bakes.some((b) => b.hydrationPct === undefined), "a bake with no hydration");
	assert.ok(sample.bakes.some((b) => b.recipeId === null), "a bake with no recipe");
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
		[{ version: 2 }, /version/],
		[{ recipes: [{ ...recipe, ingredients: [{ name: "Flour", grams: 600, role: "flower" }] }] }, /recipes\[0\]\.ingredients\[0\]\.role/],
		[{ bakes: [{ ...bake, rating: 6 }] }, /bakes\[0\]\.rating/],
		[{ bakes: [{ ...bake, startedAt: "22/11/2024" }] }, /bakes\[0\]\.startedAt/],
		[{ flours: [flour, flour] }, /flours has the id "bread-flour" twice/],
		[{ recipes: [{ ...recipe, blend: { targetProteinPct: 12, parts: [{ flourId: "rye", share: 1 }] } }] }, /not in flours/],
	];
	for (const [over, message] of cases) {
		assert.throws(() => parseDataFile(file(over)), (err) => err instanceof DataFileError && message.test(err.message));
	}
	assert.throws(() => parseDataFile("{not json"), DataFileError);
});
