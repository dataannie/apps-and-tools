// Checks data/seed.json against data/raw/*.json. Usage: node scripts/check-seed.mjs
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseDataFile } from "../src/db.js";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const failures = [];
const check = (label, ok, detail = "") => {
	console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
	if (!ok) failures.push(label);
};

const seed = JSON.parse(readFileSync(join(DATA, "seed.json"), "utf8"));
check("seed.json parses with version 2 and the three collections", seed.version === 2 && ["flours", "recipes", "bakes"].every((k) => Array.isArray(seed[k])));
let parsed;
try {
	parsed = parseDataFile(structuredClone(seed));
} catch (err) {
	parsed = err.message;
}
check("the app's own parseDataFile reads seed.json unchanged", isDeepStrictEqual(parsed, seed), typeof parsed === "string" ? parsed : "");

const raw = new Map(
	readdirSync(join(DATA, "raw"))
		.filter((f) => f.endsWith(".json"))
		.map((f) => JSON.parse(readFileSync(join(DATA, "raw", f), "utf8")).content.sheets[0])
		.map((s) => [s.properties.title, (s.data[0].rowData ?? []).map((r) => r.values ?? [])]),
);
const str = (c) => c?.userEnteredValue?.stringValue?.trim();

function hydration(recipe) {
	const sum = (role) => recipe.ingredients.filter((i) => i.role === role).reduce((a, i) => a + i.grams, 0);
	const s = recipe.starterWaterFraction;
	const flour = sum("flour") + sum("starter") * (1 - s);
	const water = sum("water") + sum("starter") * s;
	return { flour, water, pct: Math.round((water / flour) * 10000) / 100 };
}

check("12 recipes", seed.recipes.length === 12, `${seed.recipes.length}`);
const noFlour = seed.recipes.filter((r) => !r.ingredients.some((i) => i.role === "flour")).map((r) => r.id);
check("every recipe has a flour ingredient", noFlour.length === 0, noFlour.join(", "));

const discard = seed.recipes.filter((r) => r.kind === "discard").map((r) => r.id);
check("discard recipes are Banana Bread (CC) and Sourdough Pancake", discard.join() === "banana-bread-cc,sourdough-pancake", discard.join(", "));
check("every other recipe is bread", seed.recipes.every((r) => r.kind === "bread" || discard.includes(r.id)));

const nk = seed.recipes.find((r) => r.id === "no-knead-1");
const h = hydration(nk);
check("No Knead 1 total flour with starter is 713.5", h.flour === 713.5, `${h.flour}`);
check("No Knead 1 total water is 510.5", h.water === 510.5, `${h.water}`);
check("No Knead 1 hydration is 71.55%", h.pct === 71.55, `${h.pct}`);

for (const [title, rows] of raw) {
	const cell = rows.find((r) => str(r[1]) === "Hydration")?.[2]?.formattedValue;
	if (!cell) continue;
	const recipe = seed.recipes.find((r) => r.name === title.trim());
	const ours = recipe && hydration(recipe).pct;
	check(`"${title.trim()}" hydration matches the sheet's ${cell}`, ours === parseFloat(cell), `${ours}%`);
}

const logRows = raw.get("Baking Log").slice(1).filter((r) => r.some((c) => c.userEnteredValue));
check("every Baking Log row is a bake", logRows.length === seed.bakes.length, `${logRows.length} sheet rows, ${seed.bakes.length} bakes`);

const missingText = [];
logRows.forEach((r, n) => {
	const bake = seed.bakes[n] ?? { recipeName: null, recipeId: null };
	const blob = JSON.stringify(bake);
	r.forEach((c, col) => {
		const t = str(c);
		if (!t) return;
		const kept = col === 2 ? bake.recipeName === t || bake.recipeId !== null : blob.includes(JSON.stringify(t).slice(1, -1));
		if (!kept) missingText.push(`row ${n + 2} col ${col + 1}`);
	});
});
check("every text cell in the log is kept in its bake", missingText.length === 0, missingText.join(", "));

const dupes = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);
const ids = [...seed.flours, ...seed.recipes, ...seed.bakes].map((x) => x.id);
check("ids are unique lowercase slugs", dupes(ids).length === 0 && ids.every((id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)), dupes(ids).join(", "));

const recipeIds = new Set(seed.recipes.map((r) => r.id));
check("bake recipeIds resolve or are null", seed.bakes.every((b) => b.recipeId === null || recipeIds.has(b.recipeId)));
const titled = seed.bakes.filter((b) => b.title !== undefined);
check(
	"a titled bake is a variation: it names its recipe, keeps the recipe's name and has a title of its own",
	titled.length > 0 && titled.every((b) => b.recipeId !== null && b.recipeName === seed.recipes.find((r) => r.id === b.recipeId).name && b.title !== b.recipeName),
	`${titled.length} titled`,
);
check("bakes have no blend, since the log has no flour weights per flour", seed.bakes.every((b) => !("blend" in b)));
check("bakes have photoIds [] and no rating", seed.bakes.every((b) => Array.isArray(b.photoIds) && b.photoIds.length === 0 && !("rating" in b)));

const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const badDates = seed.bakes.filter((b) => !iso.test(b.startedAt) || (b.bakedAt !== undefined && (!iso.test(b.bakedAt) || b.bakedAt < b.startedAt))).map((b) => b.id);
check("bake times are zone-free ISO and bakedAt >= startedAt", badDates.length === 0, badDates.join(", "));

check("hydrationPct is a percent number", seed.bakes.every((b) => b.hydrationPct === undefined || (b.hydrationPct > 40 && b.hydrationPct < 120)));
check("proteinPct is a percent number", seed.flours.every((f) => f.proteinPct > 1 && f.proteinPct <= 100));
check("Vital Wheat Gluten is 75%", seed.flours.find((f) => f.id === "vital-wheat-gluten")?.proteinPct === 75);
check("starterWaterFraction is 0 to 1", seed.recipes.every((r) => r.starterWaterFraction >= 0 && r.starterWaterFraction <= 1));

if (failures.length) {
	console.error(`\n${failures.length} check(s) failed`);
	process.exit(1);
}
console.log(`\nall checks passed: ${seed.flours.length} flours, ${seed.recipes.length} recipes, ${seed.bakes.length} bakes`);
