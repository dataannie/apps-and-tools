// Reads data/raw/*.json (Google Sheets API responses) and writes data/seed.json.
// Usage: node scripts/import-sheet.mjs
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const RAW = join(DATA, "raw");

// Every per-tab fix lives here. Recipes are emitted in this order. A recipe tab is a bread recipe unless it says discard.
const TABS = [
	{ title: "No Knead 1" },
	{ title: "Pain de Campagne" },
	{ title: "Espresso Chocolate", roles: { Coffee: "water" } },
	{ title: "Cranberry Walnut" },
	{ title: "Banana Bread (CC) ", name: "Banana Bread (CC)", kind: "discard" },
	{ title: "Detriot Style Dough", name: "Detroit Style Dough" },
	{ title: "Easy Everyday" },
	{ title: "10 minute sourdough" },
	{
		title: "King Arthur Sandwich",
		groupLabels: { 1: "levain" },
		stepMinutes: { 0: 720, 1: undefined },
		ingredientNotes: { "Yeast (tsp)": "1/3 flour starter can replace the yeast" },
	},
	{ title: "Vermont Sourdough", groupLabels: { 1: "levain" } },
	{ title: "Sandwich Ben Starr", groupLabels: { 1: "paste" } },
	{ title: "Sourdough Pancake", kind: "discard" },
	{ title: "Baking Log", type: "log" },
	{ title: "Add Protein Calculator", type: "flours" },
];

// Baking Log hand fixes, keyed by sheet row number.
const LOG_FIXES = {
	12: { startedAt: "2024-12-01T22:45" },
	24: { bakedAt: "2025-01-01T11:00" },
	25: { bakedAt: "2025-01-02T12:00" },
	26: { bakedAt: "2025-01-03T14:00" },
	27: { bakedAt: "2025-01-03T13:00" },
	30: { bakedAt: "2025-01-11T00:00" },
	31: { bakedAt: "2025-01-11T00:00" },
	32: { bakedAt: "2025-01-12T11:00" },
	41: { startedAt: "2025-02-08T00:00" },
	52: { startedAt: "2026-02-05T00:00" },
};

// Log recipe names that are not an exact (case and space insensitive) recipe name. A variation of a recipe gets a
// title: true keeps the log's name as the title, and a string replaces it.
const RECIPE_ALIASES = {
	"no knead": { id: "no-knead-1" },
	"pain de campagn": { id: "pain-de-campagne" },
	"pain de campange": { id: "pain-de-campagne" },
	"king arthur sandwich bread": { id: "king-arthur-sandwich" },
	"cranberry walnut and blue cheese walnut": { id: "cranberry-walnut", title: true },
	"jalapeno cheese": { id: "cranberry-walnut", title: "Jalapeno cheddar" },
};

const ROLE_RULES = [
	["starter", /starter|levain/i],
	["salt", /salt/i],
	["water", /^(boiling )?water$/i],
	["flour", /flour|whole ?wheat|whole ?meal|\brye\b|\boats?\b|spelt/i],
];

const UNIT_RULES = [
	[/\(tsp\)/i, "amount in tsp"],
	[/\(ml\)/i, "amount in ml"],
	[/^eggs?$/i, "amount is a count"],
];

const LOG_COLUMNS = ["startedAt", "bakedAt", "recipe", "flourGrams", "starterCondition", "hydration", "variations", "proofNotes", "makingNotes", "bakingNotes", "resultNotes"];

const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
const round = (x, dp) => Math.round(x * 10 ** dp) / 10 ** dp;

const value = (cell) => {
	const v = cell?.userEnteredValue;
	if (!v) return undefined;
	if ("stringValue" in v) return v.stringValue;
	if ("numberValue" in v) return v.numberValue;
	const n = Number(cell.formattedValue?.replace(/[$,%]/g, ""));
	return Number.isFinite(n) ? n : undefined;
};
const text = (cell) => (typeof cell?.userEnteredValue?.stringValue === "string" ? cell.userEnteredValue.stringValue.trim() || undefined : undefined);
const num = (cell) => (typeof cell?.userEnteredValue?.numberValue === "number" ? cell.userEnteredValue.numberValue : undefined);

function serialToIso(serial) {
	const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 1440) * 60000);
	return d.toISOString().slice(0, 16);
}

function readTabs() {
	const byTitle = new Map();
	for (const file of readdirSync(RAW).filter((f) => f.endsWith(".json")).sort()) {
		const sheet = JSON.parse(readFileSync(join(RAW, file), "utf8")).content.sheets[0];
		const title = sheet.properties.title;
		if (!TABS.some((t) => t.title === title)) throw new Error(`${file}: tab "${title}" is not in TABS`);
		byTitle.set(title, (sheet.data[0].rowData ?? []).map((r) => r.values ?? []));
	}
	for (const t of TABS) if (!byTitle.has(t.title)) throw new Error(`no raw file for tab "${t.title}"`);
	return byTitle;
}

function roleOf(name, tab) {
	return tab.roles?.[name] ?? ROLE_RULES.find(([, re]) => re.test(name))?.[0] ?? "other";
}

function parseRecipe(tab, rows) {
	const name = tab.name ?? tab.title.trim();
	const headerAt = rows.findIndex((r) => text(r[1]) === "Ingredient");
	const weightCol = rows[headerAt].findIndex((c) => text(c)?.startsWith("Recipe Weight"));
	const url = text(rows[0]?.[0]);

	const ingredients = [];
	let i = headerAt + 1;
	for (; i < rows.length; i++) {
		const r = rows[i];
		const raw = text(r[1]);
		if (!raw || /^total/i.test(raw)) break;
		const group = num(r[0]);
		const label = tab.groupLabels?.[group];
		const notes = [
			...r.slice(weightCol + 2).map(text),
			tab.ingredientNotes?.[raw],
			UNIT_RULES.find(([re]) => re.test(raw))?.[1],
		].filter(Boolean);
		ingredients.push({
			name: label ? `${raw} (${label})` : raw,
			grams: round(value(r[weightCol]), 4),
			role: roleOf(raw, tab),
			...(notes.length && { note: notes.join("; ") }),
		});
	}

	const steps = rows
		.slice(i)
		.filter((r) => typeof num(r[0]) === "number" && text(r[1]))
		.map((r, n) => {
			const fixed = tab.stepMinutes && n in tab.stepMinutes;
			const minutes = fixed ? tab.stepMinutes[n] : Math.round((num(r[2]) ?? 0) * 1440) || undefined;
			return { text: text(r[1]), ...(minutes && { minutes }) };
		});

	const hasStarter = ingredients.some((x) => x.role === "starter");
	const starterRow = rows.find((r) => text(r[1]) === "Starter %");
	return {
		id: slug(name),
		name,
		...(url?.startsWith("http") && { sourceUrl: url }),
		starterWaterFraction: hasStarter ? (num(starterRow?.[2]) ?? 0.5) : 0,
		ingredients,
		steps,
		kind: tab.kind ?? "bread",
	};
}

function parseFlours(rows) {
	const flours = [];
	for (const r of rows.slice(1)) {
		const name = text(r[0]);
		if (!name || name === "Total") break;
		flours.push({ id: slug(name), name, proteinPct: round(num(r[2]) * 100, 4), pricePer100g: num(r[4]) });
	}
	return flours;
}

function matchRecipe(logName, recipes) {
	const key = norm(logName);
	const exact = recipes.find((r) => norm(r.name) === key);
	if (exact) return { recipeId: exact.id, recipeName: exact.name };
	const alias = RECIPE_ALIASES[key];
	if (!alias) return { recipeId: null, recipeName: logName };
	const recipe = recipes.find((r) => r.id === alias.id);
	return { recipeId: recipe.id, recipeName: recipe.name, title: alias.title === true ? logName : alias.title };
}

function parseLog(rows, recipes) {
	const seen = new Map();
	const bakes = [];
	rows.forEach((r, idx) => {
		const sheetRow = idx + 1;
		if (sheetRow === 1 || !r.some((c) => c.userEnteredValue)) return;
		const cells = Object.fromEntries(LOG_COLUMNS.map((k, c) => [k, r[c]]));
		const fix = LOG_FIXES[sheetRow] ?? {};
		const startedAt = fix.startedAt ?? (num(cells.startedAt) !== undefined ? serialToIso(num(cells.startedAt)) : undefined);
		const bakedAt = fix.bakedAt ?? (num(cells.bakedAt) !== undefined ? serialToIso(num(cells.bakedAt)) : undefined);
		const { recipeId, recipeName, title } = matchRecipe(text(cells.recipe), recipes);
		const loggedHydration = num(cells.hydration);
		const hydrationPct = loggedHydration === undefined ? undefined : round(loggedHydration * 100, 2);
		const variations = text(cells.variations);
		const making = text(cells.makingNotes);
		const makingNotes = [variations && `Variations: ${variations}`, making].filter(Boolean).join("\n\n") || undefined;

		const base = `bake-${(startedAt ?? "undated").slice(0, 10)}-${recipeId ?? slug(recipeName)}`;
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		bakes.push({
			id: n === 1 ? base : `${base}-${n}`,
			recipeId,
			recipeName,
			title,
			startedAt,
			bakedAt,
			flourGrams: num(cells.flourGrams),
			hydrationPct,
			starterCondition: text(cells.starterCondition),
			proofNotes: text(cells.proofNotes),
			makingNotes,
			bakingNotes: text(cells.bakingNotes),
			resultNotes: text(cells.resultNotes),
			photoIds: [],
			_sheetRow: sheetRow,
		});
	});
	return bakes;
}

function report(bakes) {
	for (const b of bakes) {
		const days = b.bakedAt && (Date.parse(b.bakedAt) - Date.parse(b.startedAt)) / 864e5;
		const why = !b.startedAt ? "no start date" : days < 0 ? "bake before start" : days > 21 ? `bake ${days.toFixed(0)} days after start` : null;
		if (why) console.warn(`log row ${b._sheetRow}: ${why} (${b.startedAt} -> ${b.bakedAt}); add a LOG_FIXES entry`);
	}
	const blank = bakes.filter((b) => b.hydrationPct === undefined).map((b) => b._sheetRow);
	console.log(`log rows with no hydration: ${blank.join(", ")}`);
	const unmatched = bakes.filter((b) => !b.recipeId).map((b) => `${b._sheetRow} "${b.recipeName}"`);
	console.log(`log rows with no recipe tab: ${unmatched.join(", ") || "none"}`);
}

function main() {
	const tabs = readTabs();
	const recipes = TABS.filter((t) => !t.type).map((t) => parseRecipe(t, tabs.get(t.title)));
	const flours = parseFlours(tabs.get("Add Protein Calculator"));
	const bakes = parseLog(tabs.get("Baking Log"), recipes);
	report(bakes);
	const titled = bakes.filter((b) => b.title).map((b) => `${b._sheetRow} "${b.title}" based on ${b.recipeId}`);
	console.log(`log rows with a title: ${titled.join(", ") || "none"}`);
	const seed = { version: 2, flours, recipes, bakes: bakes.map(({ _sheetRow, ...b }) => b) };
	const out = join(DATA, "seed.json");
	writeFileSync(`${out}.tmp`, `${JSON.stringify(seed, null, "\t")}\n`);
	renameSync(`${out}.tmp`, out);
	console.log(`wrote ${out}: ${flours.length} flours, ${recipes.length} recipes, ${bakes.length} bakes`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
