// End-to-end smoke test in headless Chromium with iPhone emulation. It serves apps/ as the web root and opens
// /baking-calculator/, as GitHub Pages does, and starts from an empty app with the data in test/fixtures/sample.json.
// Run: node scripts/smoke.mjs            (add --shots <dir> to save a screenshot of each screen, and --dark for dark mode)
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { blendPlan, hydration, round } from "../src/calc.js";

const { chromium, devices } = createRequire(import.meta.url)("playwright");

const appDir = fileURLToPath(new URL("../", import.meta.url));
const webRoot = fileURLToPath(new URL("../../", import.meta.url));
const fixturePath = fileURLToPath(new URL("../test/fixtures/sample.json", import.meta.url));
const sample = JSON.parse(readFileSync(fixturePath, "utf8"));
const shotsAt = process.argv.indexOf("--shots");
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const colorScheme = process.argv.includes("--dark") ? "dark" : "light";
const port = 8100 + Math.floor(Math.random() * 800);
const origin = `http://127.0.0.1:${port}`;
const base = `${origin}/baking-calculator/`;

function check(ok, what) {
	if (!ok) throw new Error(`FAIL ${what}`);
	console.log(`ok   ${what}`);
}

// Saves what the phone shows, one screen at a time from the top, up to four screens.
async function shot(page, name) {
	if (!shotsDir) return;
	await page.evaluate(() => document.getElementById("toast").classList.remove("show"));
	await page.waitForTimeout(250);
	const { height, view } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, view: innerHeight }));
	const last = Math.max(0, height - view);
	for (let i = 0, y = 0; i < 4; i++, y += view - 160) {
		await page.evaluate((top) => window.scrollTo(0, top), Math.min(y, last));
		await page.waitForTimeout(150);
		const file = `${shotsDir}/${name}${i ? `-${i + 1}` : ""}.png`;
		await page.screenshot({ path: file });
		console.log(`shot ${file}`);
		if (y >= last) break;
	}
	await page.evaluate(() => window.scrollTo(0, 0));
}

async function waitForServer() {
	for (let i = 0; i < 50; i++) {
		try {
			if ((await fetch(base)).ok) return;
		} catch {}
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error("The http server did not start.");
}

const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", webRoot], { stdio: "ignore" });
const browser = await chromium.launch();
const errors = [];

try {
	if (shotsDir) mkdirSync(shotsDir, { recursive: true });
	await waitForServer();
	const context = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2, locale: "en-AU", timezoneId: "Australia/Sydney", colorScheme });
	const page = await context.newPage();
	page.on("pageerror", (err) => errors.push(err.message));
	// Pages serves only the app folder, so every request must stay under it, and data/ is never deployed.
	const strayRequests = [];
	context.on("request", (req) => {
		const url = req.url();
		if (url.startsWith(origin) && (!url.startsWith(base) || url.startsWith(`${base}data/`))) strayRequests.push(url);
	});

	// An empty app on first run
	await page.goto(base);
	await page.locator(".empty-state").waitFor();
	check((await page.locator(".empty-state p").textContent()).startsWith("No recipes yet."), "an empty app says it has no recipes");
	check((await page.locator(".empty-state a").count()) === 1, "the empty state has one button");
	await shot(page, "0-empty-recipes");
	await page.click(".tabs a[data-tab=bakes]");
	await page.locator(".empty", { hasText: "No bakes yet." }).waitFor();
	check((await page.locator(".segmented").count()) === 0, "an empty bake log says so and shows no sort buttons");
	await page.click(".tabs a[data-tab=flours]");
	await page.locator(".empty", { hasText: "No flours yet." }).waitFor();
	check((await page.locator("form.card").count()) === 1, "an empty flour list says so and still offers Add a flour");

	// Restore the fixture through the Settings file input, as the phone does with data/seed.json
	await page.click(".tabs a[data-tab=recipes]");
	await page.click(".empty-state a");
	await page.waitForURL(/#\/settings$/);
	check(true, "the empty state button opens Settings");
	await page.setInputFiles("#restore-input", fixturePath);
	const counts = `${sample.recipes.length} recipes, ${sample.bakes.length} bakes and ${sample.flours.length} flours`;
	await page.locator("p[role=status]", { hasText: `Restored ${counts}.` }).waitFor();
	check(true, `restore on an empty app loads ${counts} without asking to replace anything`);
	check(
		(await page.locator(".card", { hasText: "On this phone" }).textContent()).includes(`${sample.recipes.length} recipes, ${sample.bakes.length} bakes`),
		"the phone counts update after the restore",
	);

	// Recipes: sorts and the discard marker
	await page.click(".tabs a[data-tab=recipes]");
	await page.locator(".row-title", { hasText: "Sample Sourdough" }).waitFor();
	const titles = () => page.locator(".list .row .row-title").allTextContents();
	const byName = sample.recipes.map((r) => r.name).sort();
	check((await page.locator(".list .row").count()) === sample.recipes.length, `recipe list shows all ${sample.recipes.length} restored recipes`);
	check(
		(await page.locator("select.sort option").allTextContents()).join(", ") === "Recently opened, Recently baked, A to Z" &&
			(await page.inputValue("select.sort")) === "opened",
		"the sort offers Recently opened, Recently baked and A to Z, and starts on Recently opened",
	);
	check((await titles()).join() === byName.join(), "with nothing opened yet, Recently opened falls back to A to Z");
	await page.selectOption("select.sort", "baked");
	check(
		(await titles()).join() === ["Sample Sourdough", "Sample Rye Loaf", "Sample Banana Bread"].join(),
		"Recently baked puts the recipe with the newest bake first and the never-baked one last",
	);
	await page.selectOption("select.sort", "name");
	check((await titles()).join() === byName.join(), "A to Z sorts by name");
	await page.selectOption("select.sort", "opened");
	const rye = page.locator(".list .row", { hasText: "Sample Rye Loaf" }).locator(".row-meta");
	check((await rye.textContent()).startsWith("500 g flour"), "a recipe with two flour lines lists their sum, 500 g");
	check((await page.locator(".list .row", { hasText: "Sample Banana Bread" }).locator(".row-meta").textContent()).endsWith("Discard"), "a discard recipe is marked Discard");
	await page.fill(".search", "rye");
	check((await page.locator(".list .row").count()) === 1, `search "rye" shows 1 recipe`);
	await page.fill(".search", "zzz");
	check((await page.locator(".list .empty").textContent()) === "No recipe matches that search.", "a search with no match says so");
	await page.fill(".search", "");
	await shot(page, "1-recipes");

	const line = (name) => page.locator(".lines li", { has: page.locator(".line-name", { hasText: new RegExp(`^${name}`) }) });
	const amount = (name) => line(name).locator(".amount").evaluate((el) => el.firstChild.textContent);
	const blendRows = async () =>
		page.locator(".blend-row").evaluateAll((rows) => rows.map((r) => `${r.querySelector(".blend-name").textContent} ${r.querySelector("input").value}`));
	const fitsWidth = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
	const targetInput = (label) => page.locator(`input[aria-label="Target ${label}"]`);
	const gramsInput = (name) => page.locator(`input[aria-label="${name} grams"]`);

	// A bread recipe opens with its last bake's blend. The rye bake has no hydration, so the recipe's own is used.
	const ryeRecipe = sample.recipes.find((r) => r.id === "sample-rye-loaf");
	const ryeBake = sample.bakes.find((b) => b.recipeId === "sample-rye-loaf");
	await page.goto(`${base}#/recipe/sample-rye-loaf`);
	await page.locator(".blend-row").first().waitFor();
	check((await blendRows()).join(", ") === "White flour 400, Rye flour 100", "Rye Loaf opens with its last bake's blend: 400 g white, 100 g rye");
	const ryeHydration = String(round(hydration(ryeRecipe.ingredients, ryeRecipe.starterWaterFraction).pct, 0.1));
	check(
		(await targetInput("protein").inputValue()) === "12" && (await targetInput("hydration").inputValue()) === ryeHydration,
		`and with its 12% protein and the recipe's own ${ryeHydration}% hydration`,
	);
	const ryePlan = blendPlan(ryeBake.blend, sample.flours);
	check(
		(await amount("White flour")) === `${ryePlan.parts[0].grams.toFixed(2)} g` && (await amount("Vital wheat gluten")) === `${ryePlan.vwgGrams.toFixed(2)} g`,
		`the blend replaces the flour lines: ${await amount("White flour")} white flour and ${await amount("Vital wheat gluten")} VWG inside the 500 g`,
	);
	check((await page.locator(".lines .split").textContent()) === "Split: White flour 400 g · Rye flour 100 g", "a recipe with two flour lines shows how they split");
	check((await line("Vital wheat gluten").locator(".running").textContent()) === "Σ 500.00", "the bowl's running total ends at the typed 500 g");
	await shot(page, "2a-recipe-bread-split");

	// A bake from the old log has no blend, so its flour weight goes to white flour
	await page.goto(`${base}#/recipe/sample-sourdough`);
	await page.locator(".blend-row").first().waitFor();
	check((await blendRows()).join(", ") === "White flour 500, Wholemeal flour 0, Rye flour 0", "Sourdough opens with white, wholemeal and rye, white at its last bake's 500 g");
	check(
		(await targetInput("protein").inputValue()) === "12" && (await targetInput("hydration").inputValue()) === "75",
		"and with 12% protein and its last bake's 75% hydration",
	);
	check((await page.locator(".lines .split").count()) === 0, "a recipe with one flour line shows no split");
	const listText = await page.locator(".lines").textContent();
	const stray = /false|undefined|NaN/.test(listText);
	check(!stray, `the ingredient list shows no "false", "undefined" or "NaN"${stray ? `: ${listText}` : ""}`);
	check((await page.locator("#flour").count()) === 0, "a bread recipe has no single flour-weight field");

	// The sheet's blend: 175 g white, 175 g wholemeal and 50 g rye at 12% protein and 75% hydration
	await gramsInput("White flour").fill("175");
	await gramsInput("Wholemeal flour").fill("175");
	await gramsInput("Rye flour").fill("50");
	const mix = ["White flour", "Wholemeal flour", "Rye flour", "Vital wheat gluten"];
	const mixAmounts = await Promise.all(mix.map(amount));
	check(mixAmounts.join(", ") === "173.90 g, 173.90 g, 49.68 g, 2.52 g", `the blend inputs change the ingredients: ${mixAmounts.join(", ")}`);
	const running = await Promise.all(mix.map((name) => line(name).locator(".running").textContent()));
	check(running.join(", ") === "Σ 173.90, Σ 347.79, Σ 397.48, Σ 400.00", `each blend line shows the bowl's running total: ${running.join(", ")}`);
	check((await amount("Starter")) === "151 g", "the 400 g blend scales Sample Sourdough's starter to 151 g");
	check((await amount("Salt")) === "12.0 g", "salt is shown to 0.1 g");
	check((await amount("Water")) === "281 g", "75% hydration sets the water to 281 g, counting the starter and the VWG");
	await targetInput("protein").fill("10");
	check((await line("Vital wheat gluten").count()) === 0 && (await amount("White flour")) === "175.00 g", "a blend that meets its protein target has no VWG line");
	await targetInput("protein").fill("12");
	await page.selectOption("select.add-flour", "oats");
	check((await blendRows()).at(-1) === "Oats 0", "+ flour adds a row for Oats at 0 g");
	await page.click('button[aria-label="Remove Oats"]');
	check((await page.locator(".blend-row").count()) === 3, "a flour row can be removed");
	check(await fitsWidth(), "the bread Recipe screen fits the phone's width");
	await shot(page, "2-recipe-bread");

	// What you type is a draft that outlives leaving the screen and closing the app
	await page.selectOption("select.add-flour", "oats");
	await gramsInput("Oats").fill("20");
	await targetInput("protein").fill("13");
	await targetInput("hydration").fill("78");
	const typed = "White flour 175, Wholemeal flour 175, Rye flour 50, Oats 20";
	const keptDraft = async () =>
		(await blendRows()).join(", ") === typed && (await targetInput("protein").inputValue()) === "13" && (await targetInput("hydration").inputValue()) === "78";
	await page.click(".tabs a[data-tab=bakes]");
	await page.locator(".list .row").first().waitFor();
	await page.click(".tabs a[data-tab=recipes]");
	await page.click(".list .row:has-text('Sample Sourdough')");
	await page.locator(".blend-row").first().waitFor();
	check(await keptDraft(), `after the Bake log and back, Sourdough keeps the typed ${typed}, 13% protein and 78% hydration`);
	await page.reload();
	await page.locator(".blend-row").first().waitFor();
	check(await keptDraft(), "and keeps them after a reload");

	// The reset icon inside the hydration box puts back the recipe's own hydration
	const resetButton = page.locator("button.input-reset");
	const recipePct = (await resetButton.getAttribute("aria-label")).match(/([\d.]+)%/)[1];
	check(await resetButton.isVisible(), `the hydration box shows a reset icon while it differs from the recipe's ${recipePct}%`);
	await resetButton.click();
	check(
		(await targetInput("hydration").inputValue()) === recipePct && !(await resetButton.isVisible()),
		`tapping reset sets hydration back to ${recipePct}% and hides the icon`,
	);
	await page.reload();
	await page.locator(".blend-row").first().waitFor();
	check((await targetInput("hydration").inputValue()) === recipePct, "the reset hydration is kept after a reload");
	await page.click('button[aria-label="Remove Oats"]');
	await targetInput("protein").fill("12");
	await targetInput("hydration").fill("75");

	// Share. Headless Chromium on Linux has no Web Share, so the fallbacks run: clipboard text and a PNG download.
	await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
	await page.click("text=Share text");
	await page.locator("#toast", { hasText: "copied" }).waitFor();
	const shared = await page.evaluate(() => navigator.clipboard.readText());
	check(
		shared.startsWith("Sample Sourdough, 400 g flour") && shared.includes("White flour: 173.90 g") && shared.includes("Starter: 151 g"),
		"Share text copies the scaled recipe with the blend",
	);
	const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Share card")]);
	const card = readFileSync(await download.path());
	check(card.subarray(1, 4).toString() === "PNG" && card.length > 10_000, `Share card draws a PNG (${card.length} bytes)`);
	if (shotsDir) await download.saveAs(`${shotsDir}/7-share-card.png`);

	// Service worker and manifest under the /baking-calculator/ subpath
	const sw = await page.evaluate(async () => {
		const reg = await navigator.serviceWorker.ready;
		return { active: Boolean(reg.active), scope: reg.scope };
	});
	check(sw.active, "service worker registers and activates");
	check(sw.scope === base, `service worker scope is ${sw.scope}`);
	const manifest = await page.evaluate(async () => {
		const href = document.querySelector("link[rel=manifest]").href;
		const m = await (await fetch(href)).json();
		const icons = await Promise.all(m.icons.map(async (i) => (await fetch(new URL(i.src, href))).ok));
		return { start: new URL(m.start_url, href).href, scope: new URL(m.scope, href).href, icons };
	});
	check(manifest.start === base && manifest.scope === base, `manifest start_url and scope resolve to ${base}`);
	check(manifest.icons.every(Boolean), `all ${manifest.icons.length} manifest icons load`);

	// Start a bake from the blend, then the recipe opens with it next time
	await page.click("text=Start bake");
	await page.waitForURL(/#\/bake\//);
	const bakeUrl = page.url();
	await page.locator(".stars-input").waitFor();
	const doughCard = page.locator(".card", { has: page.locator("h2", { hasText: /^Dough$/ }) });
	const doughLines = () =>
		doughCard
			.locator(".lines li")
			.evaluateAll((lis) => lis.map((li) => (li.classList.contains("split") ? li.textContent : `${li.querySelector(".line-name").textContent} ${li.querySelector(".amount").textContent}`)));
	const dough = await doughLines();
	check(
		dough.slice(0, 4).join(", ") === "White flour 43.8% 173.90 g, Wholemeal flour 43.8% 173.90 g, Rye flour 12.5% 49.68 g, Vital wheat gluten 2.52 g",
		`the bake's Dough card shows each flour as weighed with its share, then the VWG: ${dough.slice(0, 4).join(", ")}`,
	);
	check(dough[4] === "Protein 12% · Hydration 75%", "then the protein and hydration");
	check(dough.slice(5).join(", ") === "Starter 151 g, Water 281 g, Salt 12.0 g, Honey 1 g", `then the rest of the scaled recipe: ${dough.slice(5).join(", ")}`);
	await shot(page, "3a-bake-dough");
	await page.goto(`${base}#/recipe/sample-sourdough`);
	await page.locator(".blend-row").first().waitFor();
	check((await blendRows()).join(", ") === "White flour 175, Wholemeal flour 175, Rye flour 50", "Start bake keeps the draft, so Sourdough opens with the same blend");
	await page.goto(bakeUrl);
	await page.locator(".stars-input").waitFor();

	// Title and Based on
	await page.locator(".field", { hasText: "Title" }).locator("input").fill("Seeded");
	await page.locator(".field", { hasText: "Based on" }).locator("select").selectOption("sample-rye-loaf");
	await page.locator(".status", { hasText: "Saved" }).waitFor();
	check((await page.textContent("#title")) === "Seeded", "a title replaces the recipe name at the top");
	check((await page.textContent(".subtitle")).startsWith("based on Sample Rye Loaf"), "the entry says which recipe the bake is based on");
	check((await page.locator(".card-head a").textContent()) === "Open Sample Rye Loaf", "the recipe link follows Based on");

	// Rate it, add a photo
	await page.click('button[aria-label="4 of 5"]');
	await page.locator(".status", { hasText: "Saved" }).waitFor();
	await page.setInputFiles("#photo-input", fileURLToPath(new URL("icons/icon-512.png", `file://${appDir}`)));
	await page.locator(".photo img").waitFor();
	await page.locator(".field", { hasText: "Result" }).locator("textarea").fill("Good oven spring");
	await page.locator(".field", { hasText: "Result" }).locator("textarea").blur();
	await page.locator(".status", { hasText: "Saved" }).waitFor();
	check(await fitsWidth(), "the bake entry fits the phone's width");
	check((await doughLines()).slice(4, 6).join(", ") === "Protein 12% · Hydration 75%, Starter 80 g", "Based on Rye Loaf keeps the bake's blend and lists Rye Loaf's other lines, scaled to 400 g");
	await shot(page, "3-bake-entry");

	await page.reload();
	await page.locator(".stars-input").waitFor();
	check((await page.getAttribute('button[aria-label="4 of 5"]', "aria-pressed")) === "true", "rating 4 persists after reload");
	check((await page.locator(".photo img").count()) === 1, "photo persists after reload");
	check((await page.locator(".field", { hasText: "Result" }).locator("textarea").inputValue()) === "Good oven spring", "notes persist after reload");
	check(
		(await page.textContent("#title")) === "Seeded" && (await page.locator(".field", { hasText: "Based on" }).locator("select").inputValue()) === "sample-rye-loaf",
		"title and Based on persist after reload",
	);
	check(page.url() === bakeUrl, "reload stays on the bake entry");

	// A discard recipe scales by flour weight and has no blend, protein or hydration
	await page.goto(`${base}#/recipe/sample-banana-bread`);
	await page.locator("#flour").waitFor();
	check(
		(await page.locator(".blend-row").count()) === 0 && (await targetInput("protein").count()) === 0 && (await targetInput("hydration").count()) === 0,
		"a discard recipe shows no blend, protein or hydration",
	);
	const eggs = sample.recipes.find((r) => r.id === "sample-banana-bread").ingredients.find((i) => i.name === "Eggs");
	check((await amount("Eggs")) === String(eggs.grams), `Banana Bread shows ${eggs.grams} eggs as a count, not grams`);
	check(/^[\d.]+ tsp$/.test(await amount("Baking Soda")), "teaspoon amounts keep their unit");
	check((await amount("Salt")) === "0.25 tsp", "a quarter teaspoon shows as 0.25 tsp");
	check(await page.locator(".scale-row button").isHidden(), "the reset button is hidden at the recipe's own weight");
	await page.fill("#flour", "500");
	check((await amount("Eggs")) === String(eggs.grams * 2), "doubling the flour doubles the eggs");
	await page.click(".tabs a[data-tab=bakes]");
	await page.locator(".list .row").first().waitFor();
	await page.goBack();
	await page.locator("#flour").waitFor();
	check((await page.inputValue("#flour")) === "500", "a discard recipe keeps its typed flour weight after you leave the screen");
	await page.reload();
	await page.locator("#flour").waitFor();
	check((await page.inputValue("#flour")) === "500" && (await amount("Eggs")) === String(eggs.grams * 2), "and after a reload");
	check(await fitsWidth(), "the discard Recipe screen fits the phone's width");
	await shot(page, "2b-recipe-discard");
	const kind = (label) => page.locator(".kind-toggle button", { hasText: label });
	check((await kind("Discard").getAttribute("aria-pressed")) === "true", "the kind toggle shows Discard");
	await kind("Bread").click();
	await page.locator(".blend-row").first().waitFor();
	check((await blendRows()).join(", ") === "White flour 250, Wholemeal flour 0, Rye flour 0", "switched to Bread, it opens with the default blend at its 250 g of flour");
	await page.reload();
	await page.locator(".blend-row").first().waitFor();
	check((await kind("Bread").getAttribute("aria-pressed")) === "true", "the kind is saved to the recipe");
	await kind("Discard").click();
	await page.locator("#flour").waitFor();
	check(true, "switched back to Discard, the flour-weight field returns");

	// The recipe sorts remember what was opened and baked, and the chosen sort
	await page.goto(base);
	await page.locator(".list .row").first().waitFor();
	check(
		(await titles()).join() === ["Sample Banana Bread", "Sample Sourdough", "Sample Rye Loaf"].join(),
		"Recently opened puts the last recipe opened first",
	);
	await page.selectOption("select.sort", "baked");
	check((await titles())[0] === "Sample Rye Loaf", "Recently baked puts Rye Loaf first, now that today's bake is based on it");
	await page.reload();
	await page.locator(".list .row").first().waitFor();
	check((await page.inputValue("select.sort")) === "baked", "the chosen sort is remembered");
	await page.selectOption("select.sort", "opened");

	// Bake log
	await page.goto(`${base}#/bakes`);
	await page.locator(".list .row").first().waitFor();
	check((await page.locator(".list .row").count()) === sample.bakes.length + 1, `bake log lists ${sample.bakes.length + 1} bakes`);
	const first = page.locator(".list .row").first();
	check(
		(await first.locator(".row-title").textContent()) === "Seeded" && (await first.locator(".row-meta").first().textContent()) === "based on Sample Rye Loaf",
		"newest bake is first, with its title and the recipe it is based on",
	);
	check(
		(await page.locator(".list .row", { hasText: "Olive and rosemary" }).locator(".row-meta").first().textContent()) === "based on Sample Sourdough",
		"an imported titled bake shows its title and recipe",
	);
	check((await page.locator(".list .row img.thumb").count()) === 1, "the new bake shows its photo thumbnail");
	const rowLine = (title) => page.locator(".list .row", { has: page.locator(".row-title", { hasText: title }) }).locator(".row-meta:not(.stars)").last().textContent();
	check((await rowLine("Seeded")) === "White 175 · Wholemeal 175 · Rye 50 · 12% protein · 75%", `a blend bake's row lists its typed weights, protein and hydration: ${await rowLine("Seeded")}`);
	check((await rowLine("Sample Rye Loaf")) === "White 400 · Rye 100 · 12% protein", "a blend bake with no hydration leaves it out");
	check((await rowLine("Olive and rosemary")) === "500 g · 75%", "a bake with no blend shows its flour weight and hydration");
	await shot(page, "4-bake-log");
	await page.click(".list .row:has-text('Plain Bagels')");
	await page.locator(".stars-input").waitFor();
	check((await doughLines()).join() === "Flour 500 g · Hydration 58%", "a logged bake with no blend and no recipe shows only its flour weight and hydration");
	await page.goBack();
	await page.click(".list .row:has-text('Olive and rosemary')");
	await page.locator(".stars-input").waitFor();
	const olive = await doughLines();
	check(olive[0] === "Flour 500 g · Hydration 75%" && olive[1] === "Flour 500 g" && olive.includes("Water 351 g"), `with a recipe, it lists the recipe scaled to its flour weight: ${olive.join(", ")}`);
	await page.goBack();
	await page.locator(".list .row").first().waitFor();
	await page.click("text=Best rated");
	check((await page.locator(".list .row .row-title").first().textContent()) === "Seeded", "sorting by rating puts the rated bake first");
	await page.click("text=Newest");

	// Flours
	await page.goto(`${base}#/flours`);
	await page.locator(".card input").first().waitFor();
	await shot(page, "5-flours");

	// Settings: export to a stand-in for the Apps Script web app
	let request;
	let reply = { ok: true, counts: { flours: sample.flours.length, recipes: sample.recipes.length, bakes: sample.bakes.length + 1 } };
	await page.route("https://script.google.com/**", (route) => {
		request = route.request();
		route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) });
	});
	await page.goto(`${base}#/settings`);
	await page.fill('input[type="url"]', "https://script.google.com/macros/s/test/exec");
	await page.click("text=Export to sheet");
	await page.locator("p[role=status]", { hasText: "Exported" }).waitFor();
	const sent = JSON.parse(request.postData());
	check(request.headers()["content-type"].startsWith("text/plain"), "export posts as text/plain, so there is no CORS preflight");
	check(sent.version === 2 && sent.bakes.length === sample.bakes.length + 1 && sent.recipes.length === sample.recipes.length, "export body is the data file format");
	reply = { ok: false, error: "Another export is still running." };
	await page.click("text=Export to sheet");
	await page.locator("p[role=status]", { hasText: "Export failed. Another export is still running." }).waitFor();
	check(true, "export shows the script's error");
	await shot(page, "6-settings");

	// A phone that already holds data from app version 1: the update upgrades the stored records in place
	const oldPhone = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2, locale: "en-AU", timezoneId: "Australia/Sydney", colorScheme });
	const old = await oldPhone.newPage();
	old.on("pageerror", (err) => errors.push(err.message));
	await old.goto(`${base}manifest.webmanifest`);
	const v1Blend = { targetProteinPct: 12, parts: [{ flourId: "white-flour", share: 1 }] };
	const { kind: _, ...v1Sourdough } = sample.recipes.find((r) => r.id === "sample-sourdough");
	const v1 = {
		flours: sample.flours,
		recipes: [
			{ ...v1Sourdough, blend: v1Blend },
			{ id: "sourdough-pancake", name: "Sourdough Pancake", starterWaterFraction: 0.5, ingredients: [{ name: "Flour", grams: 240, role: "flour" }], steps: [] },
		],
		bakes: [{ id: "old-bake", recipeId: "sample-sourdough", recipeName: "Sample Sourdough", startedAt: "2025-01-10T08:30", flourGrams: 450, hydrationPct: 70, blend: { ...v1Blend, vwgGrams: 2 }, photoIds: [] }],
	};
	await old.evaluate(
		(v1) =>
			new Promise((resolve, reject) => {
				const req = indexedDB.open("baking-calculator", 1);
				req.onupgradeneeded = () => ["flours", "recipes", "bakes", "photos"].forEach((n) => req.result.createObjectStore(n, { keyPath: "id" }));
				req.onsuccess = () => {
					const tx = req.result.transaction(["flours", "recipes", "bakes"], "readwrite");
					for (const [name, items] of Object.entries(v1)) items.forEach((item) => tx.objectStore(name).put(item));
					tx.oncomplete = () => (req.result.close(), resolve());
					tx.onerror = () => reject(tx.error);
				};
			}),
		v1,
	);
	await old.goto(base);
	await old.locator(".list .row").first().waitFor();
	check(
		(await old.locator(".list .row", { hasText: "Sourdough Pancake" }).locator(".row-meta").textContent()).endsWith("Discard"),
		"after the update, a version 1 Sourdough Pancake on the phone is a discard recipe",
	);
	await old.goto(`${base}#/recipe/sample-sourdough`);
	await old.locator(".blend-row").first().waitFor();
	const oldRows = await old.locator(".blend-row input").evaluateAll((inputs) => inputs.map((i) => i.value));
	check(
		oldRows.join() === "450,0,0" && (await old.locator('input[aria-label="Target hydration"]').inputValue()) === "70",
		"a version 1 bake's share blend is dropped, so the recipe opens with white flour at its 450 g and its 70% hydration",
	);
	check(!/NaN|undefined|false/.test(await old.locator(".lines").textContent()), "the upgraded recipe's ingredients have no NaN");
	const stored = await old.evaluate(
		() =>
			new Promise((resolve) => {
				indexedDB.open("baking-calculator").onsuccess = (e) => {
					const tx = e.target.result.transaction(["recipes", "bakes"]);
					const out = {};
					tx.objectStore("recipes").getAll().onsuccess = (r) => (out.recipes = r.target.result);
					tx.objectStore("bakes").getAll().onsuccess = (r) => (out.bakes = r.target.result);
					tx.oncomplete = () => resolve(out);
				};
			}),
	);
	check(
		stored.recipes.map((r) => `${r.id}:${r.kind}`).sort().join() === "sample-sourdough:bread,sourdough-pancake:discard" &&
			[...stored.recipes, ...stored.bakes].every((x) => !("blend" in x)),
		"the stored version 1 records now have a kind and no share blends",
	);
	await oldPhone.close();

	// Offline second visit
	await page.evaluate(() => navigator.serviceWorker.ready);
	server.kill();
	await context.setOffline(true);
	await page.goto(base);
	await page.locator(".row-title", { hasText: "Sample Sourdough" }).waitFor();
	check(true, "app loads from /baking-calculator/ with the network off and the server stopped");
	await page.goto(`${base}#/bakes`);
	await page.locator(".list .row").first().waitFor();
	check((await page.locator(".list .row").count()) === sample.bakes.length + 1, "bake log works offline");
	check(strayRequests.length === 0, `no request leaves ${base} or touches data/${strayRequests.length ? `: ${strayRequests.join(", ")}` : ""}`);

	check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join("; ")}` : ""}`);
	console.log("smoke passed");
} catch (err) {
	console.error(err.message);
	if (errors.length) console.error(`page errors: ${errors.join("; ")}`);
	process.exitCode = 1;
} finally {
	await browser.close();
	server.kill();
}
