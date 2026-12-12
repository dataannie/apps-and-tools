import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../Code.gs", import.meta.url), "utf8");

// Loads Code.gs into a fresh context with fake Apps Script services backed by
// an in-memory spreadsheet: { [tabName]: { values: [][], formats: {} } }.
function loadScript({ tabs = {}, lockFree = true } = {}) {
	const lock = { held: false, released: 0 };
	const spreadsheet = {
		getSheetByName: (name) => (tabs[name] ? fakeSheet(tabs[name]) : null),
		insertSheet: (name) => {
			tabs[name] = { values: [], formats: {} };
			return fakeSheet(tabs[name]);
		},
	};
	const context = {
		SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, flush() {} },
		LockService: {
			getScriptLock: () => ({
				tryLock: () => (lock.held = lockFree),
				releaseLock: () => {
					lock.held = false;
					lock.released++;
				},
			}),
		},
		ContentService: {
			MimeType: { JSON: "application/json" },
			createTextOutput: (text) => ({ text, setMimeType(type) { this.type = type; return this; } }),
		},
	};
	vm.createContext(context);
	vm.runInContext(source, context);
	const post = (body) => {
		const out = context.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } });
		assert.equal(out.type, "application/json");
		return JSON.parse(out.text);
	};
	return { context, tabs, lock, post };
}

function fakeSheet(tab) {
	return {
		clear() {
			tab.values = [];
			tab.formats = {};
		},
		getRange: (row, col, rows, cols) => ({
			setValues(values) {
				assert.equal(values.length, rows);
				values.forEach((v, i) => {
					assert.equal(v.length, cols, `row ${i} width`);
					tab.values[row - 1 + i] = [...v];
				});
			},
			setNumberFormat(format) {
				for (let r = row; r < row + rows; r++) tab.formats[`${r},${col}`] = format;
			},
			setFontWeight() {},
		}),
		setFrozenRows() {},
	};
}

const sample = {
	version: 1,
	flours: [
		{ id: "bread", name: "Bread Flour", proteinPct: 11.6, pricePer100g: 0.32 },
		{ id: "vwg", name: "Vital Wheat Gluten", proteinPct: 75, pricePer100g: 2.1 },
	],
	recipes: [
		{
			id: "no-knead-1",
			name: "No Knead 1",
			sourceUrl: "https://example.com/no-knead",
			starterWaterFraction: 0.5,
			ingredients: [
				{ name: "Bread flour", grams: 600, role: "flour" },
				{ name: "Water", grams: 397, role: "water", note: "warm" },
				{ name: "Starter", grams: 227, role: "starter" },
				{ name: "Salt", grams: 12, role: "salt" },
			],
			steps: [{ text: "Mix", minutes: 10 }],
		},
		{ id: "empty", name: "Empty Draft", starterWaterFraction: 0, ingredients: [], steps: [] },
	],
	bakes: [
		{
			id: "b1",
			recipeId: "no-knead-1",
			recipeName: "No Knead 1",
			startedAt: "2024-11-22T08:45",
			bakedAt: "2024-11-23T07:30",
			flourGrams: 400,
			hydrationPct: 71.55,
			blend: { targetProteinPct: 12, parts: [{ flourId: "bread", share: 1 }], vwgGrams: 2.52 },
			starterCondition: "Peaked",
			proofNotes: "Overnight fridge",
			makingNotes: "Slap and fold",
			bakingNotes: "250C lid on",
			resultNotes: "Open crumb",
			rating: 4,
			photoIds: ["p1"],
		},
		{
			id: "b2",
			recipeId: null,
			recipeName: "Mystery Loaf",
			startedAt: "2024-12-01",
			flourGrams: 500,
			hydrationPct: 65,
			photoIds: [],
		},
	],
};

// Days since 1899-12-30, the sheet epoch. 2024-11-22 is serial 45618.
const serial = (days, h = 0, m = 0) => days + (h * 60 + m) / 1440;

test("writes the three app tabs with one row per ingredient, bake and flour", () => {
	const { tabs, post } = loadScript();
	const res = post(sample);
	assert.deepEqual(res, { ok: true, counts: { flours: 2, recipes: 2, bakes: 2 } });

	assert.deepEqual(tabs["App Recipes"].values, [
		["Recipe ID", "Recipe", "Source URL", "Ingredient", "Grams", "Role", "Note"],
		["no-knead-1", "No Knead 1", "https://example.com/no-knead", "Bread flour", 600, "flour", ""],
		["no-knead-1", "No Knead 1", "https://example.com/no-knead", "Water", 397, "water", "warm"],
		["no-knead-1", "No Knead 1", "https://example.com/no-knead", "Starter", 227, "starter", ""],
		["no-knead-1", "No Knead 1", "https://example.com/no-knead", "Salt", 12, "salt", ""],
		["empty", "Empty Draft", "", "", "", "", ""],
	]);

	const log = tabs["App Log"].values;
	assert.deepEqual(log[0], [
		"Start", "Bake", "Recipe", "Flour Weight", "Starter Condition", "Hydration %",
		"Variations", "Proof Notes", "Making Notes", "Baking", "Result Notes", "Rating",
	]);
	const [start, bake, ...rest] = log[1];
	assert.ok(Math.abs(start - serial(45618, 8, 45)) < 1e-9, `start serial ${start}`);
	assert.ok(Math.abs(bake - serial(45619, 7, 30)) < 1e-9, `bake serial ${bake}`);
	assert.deepEqual(rest, [
		"No Knead 1", 400, "Peaked", 0.7155,
		"100% Bread Flour; target 12% protein; VWG 2.5 g",
		"Overnight fridge", "Slap and fold", "250C lid on", "Open crumb", 4,
	]);
	assert.deepEqual(log[2], [serial(45627), "", "Mystery Loaf", 500, "", 0.65, "", "", "", "", "", ""]);

	assert.deepEqual(tabs["App Flours"].values, [
		["Flour ID", "Flour", "Protein %", "Price per 100 g"],
		["bread", "Bread Flour", 0.116, 0.32],
		["vwg", "Vital Wheat Gluten", 0.75, 2.1],
	]);
});

test("dates and percents get sheet number formats", () => {
	const { tabs, post } = loadScript();
	post(sample);
	const log = tabs["App Log"].formats;
	assert.equal(log["2,1"], "yyyy-mm-dd hh:mm");
	assert.equal(log["3,2"], "yyyy-mm-dd hh:mm");
	assert.equal(log["2,6"], "0.0#%");
	assert.equal(tabs["App Flours"].formats["2,3"], "0.0#%");
	assert.equal(tabs["App Log"].formats["1,1"], undefined, "header keeps its format");
});

test("blend summary names flours by share and falls back to the id", () => {
	const { tabs, post } = loadScript();
	const body = structuredClone(sample);
	body.bakes[0].blend = {
		targetProteinPct: 12.5,
		parts: [{ flourId: "bread", share: 2 / 3 }, { flourId: "gone", share: 1 / 3 }],
		vwgGrams: 0,
	};
	post(body);
	assert.equal(tabs["App Log"].values[1][6], "66.7% Bread Flour + 33.3% gone; target 12.5% protein");
});

test("leaves other tabs alone and gives the same sheet when run twice", () => {
	const tabs = {
		"Baking Log": { values: [["Start", "Bake"], ["mine", "keep"]], formats: {} },
		"App Log": { values: [["stale"], ["stale"], ["stale"], ["stale"], ["stale"]], formats: { "5,1": "0" } },
	};
	const { post } = loadScript({ tabs });
	post(sample);
	const first = structuredClone(tabs);
	post(sample);
	assert.deepEqual(tabs, first);
	assert.deepEqual(tabs["Baking Log"].values, [["Start", "Bake"], ["mine", "keep"]]);
	assert.equal(tabs["App Log"].values.length, 3, "stale rows are cleared");
	assert.deepEqual(Object.keys(tabs).sort(), ["App Flours", "App Log", "App Recipes", "Baking Log"]);
});

test("an empty export writes header rows only", () => {
	const { tabs, post } = loadScript();
	const res = post({ version: 1, flours: [], recipes: [], bakes: [] });
	assert.deepEqual(res, { ok: true, counts: { flours: 0, recipes: 0, bakes: 0 } });
	assert.equal(tabs["App Log"].values.length, 1);
	assert.equal(tabs["App Recipes"].values.length, 1);
	assert.equal(tabs["App Flours"].values.length, 1);
});

const bad = [
	["not JSON", "{oops"],
	["not an object", "[]"],
	["wrong version", { ...sample, version: 2 }],
	["missing version", { flours: [], recipes: [], bakes: [] }],
	["missing flours", { version: 1, recipes: [], bakes: [] }],
	["missing recipes", { version: 1, flours: [], bakes: [] }],
	["bakes not an array", { version: 1, flours: [], recipes: [], bakes: {} }],
	["bad start date", { ...sample, bakes: [{ ...sample.bakes[1], startedAt: "Nov 22" }] }],
	["rating out of range", { ...sample, bakes: [{ ...sample.bakes[1], rating: 6 }] }],
	["unknown role", { ...sample, recipes: [{ ...sample.recipes[1], ingredients: [{ name: "x", grams: 1, role: "yeast" }] }] }],
	["grams not a number", { ...sample, recipes: [{ ...sample.recipes[1], ingredients: [{ name: "x", grams: "1", role: "other" }] }] }],
];

for (const [name, body] of bad) {
	test(`rejects ${name} and writes nothing`, () => {
		const { tabs, post } = loadScript();
		const res = post(body);
		assert.equal(res.ok, false);
		assert.equal(typeof res.error, "string");
		assert.deepEqual(tabs, {});
	});
}

test("a missing body is rejected", () => {
	const { context } = loadScript();
	const res = JSON.parse(context.doPost({}).text);
	assert.equal(res.ok, false);
});

test("reports a busy lock without writing", () => {
	const { tabs, post } = loadScript({ lockFree: false });
	const res = post(sample);
	assert.equal(res.ok, false);
	assert.deepEqual(tabs, {});
});

test("releases the lock after a write fails", () => {
	const { context, lock, post } = loadScript();
	context.SpreadsheetApp.getActiveSpreadsheet = () => {
		throw new Error("sheet unavailable");
	};
	const res = post(sample);
	assert.deepEqual(res, { ok: false, error: "sheet unavailable" });
	assert.equal(lock.held, false);
	assert.equal(lock.released, 1);
});

test("a bake with no hydration exports with a blank Hydration % cell", () => {
	const { tabs, post } = loadScript();
	const bake = { id: "b1", recipeId: null, recipeName: "No Knead", startedAt: "2024-11-19T00:00", flourGrams: 200, photoIds: [] };
	const reply = post({ version: 1, flours: [], recipes: [], bakes: [bake] });
	assert.equal(reply.ok, true);
	const header = tabs["App Log"].values[0];
	assert.equal(tabs["App Log"].values[1][header.indexOf("Hydration %")], "");
});
