// End-to-end smoke test in headless Chromium with iPhone emulation. It serves apps/ as the web root and opens
// /baking-calculator/, as GitHub Pages does, and starts from an empty app with the data in test/fixtures/sample.json.
// Run: node scripts/smoke.mjs            (add --shots <dir> to save a screenshot of each screen)
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { blendPlan, round } from "../src/calc.js";

const { chromium, devices } = createRequire(import.meta.url)("playwright");

const appDir = fileURLToPath(new URL("../", import.meta.url));
const webRoot = fileURLToPath(new URL("../../", import.meta.url));
const fixturePath = fileURLToPath(new URL("../test/fixtures/sample.json", import.meta.url));
const sample = JSON.parse(readFileSync(fixturePath, "utf8"));
const shotsAt = process.argv.indexOf("--shots");
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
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
	const context = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2, locale: "en-AU", timezoneId: "Australia/Sydney" });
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

	// Recipes
	await page.click(".tabs a[data-tab=recipes]");
	await page.locator(".row-title", { hasText: "Sample Sourdough" }).waitFor();
	check((await page.locator(".list .row").count()) === sample.recipes.length, `recipe list shows all ${sample.recipes.length} restored recipes`);
	const rye = page.locator(".list .row", { hasText: "Sample Rye Loaf" }).locator(".row-meta");
	check((await rye.textContent()).startsWith("500 g flour"), "a recipe with two flour lines lists their sum, 500 g");
	await page.fill(".search", "rye");
	check((await page.locator(".list .row").count()) === 1, `search "rye" shows 1 recipe`);
	await page.fill(".search", "zzz");
	check((await page.locator(".list .empty").textContent()) === "No recipe matches that search.", "a search with no match says so");
	await page.fill(".search", "");
	await shot(page, "1-recipes");

	// Scale Sample Sourdough to 400 g
	await page.click("text=Sample Sourdough");
	await page.locator("#flour").waitFor();
	await page.fill("#flour", "400");
	const amount = (name) => page.locator(".lines li", { has: page.locator(".line-name", { hasText: new RegExp(`^${name}`) }) }).locator(".amount").textContent();
	check((await amount("Starter")) === "151 g", "Sample Sourdough at 400 g needs 151 g starter");
	check((await amount("Salt")) === "12.0 g", "salt is shown to 0.1 g");
	check((await page.locator("output.stat").textContent()) === "71.5%", "true hydration reads 71.5%");

	const target = page.locator(".field", { hasText: "Target hydration" }).locator("input");
	await target.fill("75");
	check((await amount("Water")) === "281 g", "75% target hydration sets the water to 281 g");
	check((await page.locator("output.stat").textContent()) === "75.0%", "hydration follows the target");
	await target.fill("");

	// Protein blend: two flours, 50/50, target 12%
	await page.click("text=Add a protein blend");
	await page.click("text=Add a flour");
	const parts = page.locator(".part");
	const [a, b] = sample.flours.filter((f) => f.id !== "vital-wheat-gluten");
	await parts.nth(0).locator("select").selectOption(a.id);
	await parts.nth(1).locator("select").selectOption(b.id);
	await parts.nth(0).locator("input").fill("50");
	await parts.nth(1).locator("input").fill("50");
	await page.locator(".field", { hasText: "Target protein" }).locator("input").fill("12");
	const plan = blendPlan(
		{ targetProteinPct: 12, parts: [{ flourId: a.id, share: 0.5 }, { flourId: b.id, share: 0.5 }] },
		sample.flours,
		400,
	);
	const vwgShown = await page.locator(".summary dt", { hasText: "Vital wheat gluten" }).locator("xpath=following-sibling::dd[1]").textContent();
	check(vwgShown === `${round(plan.vwgGrams, 0.1).toFixed(1)} g`, `blend panel shows ${vwgShown} VWG, matching calc.js`);
	await shot(page, "2-recipe");

	// Share. Headless Chromium on Linux has no Web Share, so the fallbacks run: clipboard text and a PNG download.
	await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
	await page.click("text=Share text");
	await page.locator("#toast", { hasText: "copied" }).waitFor();
	const shared = await page.evaluate(() => navigator.clipboard.readText());
	check(shared.startsWith("Sample Sourdough, 400 g flour") && shared.includes("Starter: 151 g"), "Share text copies the scaled recipe");
	const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Share card")]);
	const card = readFileSync(await download.path());
	check(card.subarray(1, 4).toString() === "PNG" && card.length > 10_000, `Share card draws a PNG (${card.length} bytes)`);
	if (shotsDir) await download.saveAs(`${shotsDir}/7-share-card.png`);

	// A recipe with spoons, ml and counts, and two flour lines
	await page.goto(`${base}#/recipe/sample-banana-bread`);
	await page.locator("#flour").waitFor();
	const eggs = sample.recipes.find((r) => r.id === "sample-banana-bread").ingredients.find((i) => i.name === "Eggs");
	check((await amount("Eggs")) === String(eggs.grams), `Banana Bread shows ${eggs.grams} eggs as a count, not grams`);
	check(/^[\d.]+ tsp$/.test(await amount("Baking Soda")), "teaspoon amounts keep their unit");
	check((await amount("Salt")) === "0.25 tsp", "a quarter teaspoon shows as 0.25 tsp");
	check(await page.locator(".scale-row button").isHidden(), "the reset button is hidden at the recipe's own weight");
	await shot(page, "2b-banana-bread");
	await page.goto(`${base}#/recipe/sample-sourdough`);
	await page.locator("#flour").waitFor();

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

	// Start a bake, rate it, add a photo
	await page.click("text=Start bake");
	await page.waitForURL(/#\/bake\//);
	const bakeUrl = page.url();
	await page.click('button[aria-label="4 of 5"]');
	await page.locator(".status", { hasText: "Saved" }).waitFor();
	await page.setInputFiles("#photo-input", fileURLToPath(new URL("icons/icon-512.png", `file://${appDir}`)));
	await page.locator(".photo img").waitFor();
	await page.locator(".field", { hasText: "Result" }).locator("textarea").fill("Good oven spring");
	await page.locator(".field", { hasText: "Result" }).locator("textarea").blur();
	await page.locator(".status", { hasText: "Saved" }).waitFor();
	await shot(page, "3-bake-entry");

	await page.reload();
	await page.locator(".stars-input").waitFor();
	check((await page.getAttribute('button[aria-label="4 of 5"]', "aria-pressed")) === "true", "rating 4 persists after reload");
	check((await page.locator(".photo img").count()) === 1, "photo persists after reload");
	check((await page.locator(".field", { hasText: "Result" }).locator("textarea").inputValue()) === "Good oven spring", "notes persist after reload");
	check(page.url() === bakeUrl, "reload stays on the bake entry");

	// Bake log
	await page.goto(`${base}#/bakes`);
	await page.locator(".list .row").first().waitFor();
	check((await page.locator(".list .row").count()) === sample.bakes.length + 1, `bake log lists ${sample.bakes.length + 1} bakes`);
	check((await page.locator(".list .row .row-title").first().textContent()) === "Sample Sourdough", "newest bake is first");
	check((await page.locator(".list .row img.thumb").count()) === 1, "the new bake shows its photo thumbnail");
	await shot(page, "4-bake-log");
	await page.click("text=Best rated");
	check((await page.locator(".list .row .row-title").first().textContent()) === "Sample Sourdough", "sorting by rating puts the rated bake first");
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
	check(sent.version === 1 && sent.bakes.length === sample.bakes.length + 1 && sent.recipes.length === sample.recipes.length, "export body is the data file format");
	reply = { ok: false, error: "Another export is still running." };
	await page.click("text=Export to sheet");
	await page.locator("p[role=status]", { hasText: "Export failed. Another export is still running." }).waitFor();
	check(true, "export shows the script's error");
	await shot(page, "6-settings");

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
