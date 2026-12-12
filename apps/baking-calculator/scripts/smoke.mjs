// End-to-end smoke test in headless Chromium with iPhone emulation.
// Run: node scripts/smoke.mjs            (add --shots <dir> to save a screenshot of each screen)
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { blendPlan, round } from "../src/calc.js";

const { chromium, devices } = createRequire(import.meta.url)("playwright");

const appDir = fileURLToPath(new URL("../", import.meta.url));
const seed = JSON.parse(readFileSync(new URL("data/seed.json", `file://${appDir}`), "utf8"));
const shotsAt = process.argv.indexOf("--shots");
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const port = 8100 + Math.floor(Math.random() * 800);
const base = `http://127.0.0.1:${port}/`;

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

const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", appDir], { stdio: "ignore" });
const browser = await chromium.launch();
const errors = [];

try {
	if (shotsDir) mkdirSync(shotsDir, { recursive: true });
	await waitForServer();
	const context = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2, locale: "en-AU", timezoneId: "Australia/Sydney" });
	const page = await context.newPage();
	page.on("pageerror", (err) => errors.push(err.message));

	// Recipes, loaded from the seed on first run
	await page.goto(base);
	await page.locator(".row-title", { hasText: "No Knead 1" }).waitFor();
	check((await page.locator(".list .row").count()) === seed.recipes.length, `recipe list shows all ${seed.recipes.length} seed recipes`);
	await page.fill(".search", "sour");
	const matches = seed.recipes.filter((r) => r.name.toLowerCase().includes("sour")).length;
	check((await page.locator(".list .row").count()) === matches, `search "sour" shows ${matches} recipes`);
	await page.fill(".search", "");
	await shot(page, "1-recipes");

	// Scale No Knead 1 to 400 g
	await page.click("text=No Knead 1");
	await page.locator("#flour").waitFor();
	await page.fill("#flour", "400");
	const amount = (name) => page.locator(".lines li", { has: page.locator(".line-name", { hasText: new RegExp(`^${name}`) }) }).locator(".amount").textContent();
	check((await amount("Starter")) === "151 g", "No Knead 1 at 400 g needs 151 g starter");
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
	const [a, b] = seed.flours.filter((f) => f.id !== "vital-wheat-gluten");
	await parts.nth(0).locator("select").selectOption(a.id);
	await parts.nth(1).locator("select").selectOption(b.id);
	await parts.nth(0).locator("input").fill("50");
	await parts.nth(1).locator("input").fill("50");
	await page.locator(".field", { hasText: "Target protein" }).locator("input").fill("12");
	const plan = blendPlan(
		{ targetProteinPct: 12, parts: [{ flourId: a.id, share: 0.5 }, { flourId: b.id, share: 0.5 }] },
		seed.flours,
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
	check(shared.startsWith("No Knead 1, 400 g flour") && shared.includes("Starter: 151 g"), "Share text copies the scaled recipe");
	const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Share card")]);
	const card = readFileSync(await download.path());
	check(card.subarray(1, 4).toString() === "PNG" && card.length > 10_000, `Share card draws a PNG (${card.length} bytes)`);
	if (shotsDir) await download.saveAs(`${shotsDir}/7-share-card.png`);

	// A recipe with spoons, ml and counts, and two flour lines
	await page.goto(`${base}#/recipe/banana-bread-cc`);
	await page.locator("#flour").waitFor();
	const eggs = seed.recipes.find((r) => r.id === "banana-bread-cc").ingredients.find((i) => i.name === "Eggs");
	check((await amount("Eggs")) === String(eggs.grams), `Banana Bread shows ${eggs.grams} eggs as a count, not grams`);
	check(/^[\d.]+ tsp$/.test(await amount("Baking Soda")), "teaspoon amounts keep their unit");
	check((await amount("Sea Salt")) === "0.25 tsp", "a quarter teaspoon shows as 0.25 tsp");
	check(await page.locator(".scale-row button").isHidden(), "the reset button is hidden at the recipe's own weight");
	await shot(page, "2b-banana-bread");
	await page.goto(`${base}#/recipe/no-knead-1`);
	await page.locator("#flour").waitFor();

	// Service worker
	const swActive = await page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).active));
	check(swActive, "service worker registers and activates");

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
	check((await page.locator(".list .row").count()) === seed.bakes.length + 1, `bake log lists ${seed.bakes.length + 1} bakes`);
	check((await page.locator(".list .row .row-title").first().textContent()) === "No Knead 1", "newest bake is first");
	check((await page.locator(".list .row img.thumb").count()) === 1, "the new bake shows its photo thumbnail");
	await shot(page, "4-bake-log");
	await page.click("text=Best rated");
	check((await page.locator(".list .row .row-title").first().textContent()) === "No Knead 1", "sorting by rating puts the rated bake first");
	await page.click("text=Newest");

	// Flours
	await page.goto(`${base}#/flours`);
	await page.locator(".card input").first().waitFor();
	await shot(page, "5-flours");

	// Settings: export to a stand-in for the Apps Script web app
	let request;
	let reply = { ok: true, counts: { flours: seed.flours.length, recipes: seed.recipes.length, bakes: seed.bakes.length + 1 } };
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
	check(sent.version === 1 && sent.bakes.length === seed.bakes.length + 1 && sent.recipes.length === seed.recipes.length, "export body is the data file format");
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
	await page.locator(".row-title", { hasText: "No Knead 1" }).waitFor();
	check(true, "app loads with the network off and the server stopped");
	await page.goto(`${base}#/bakes`);
	await page.locator(".list .row").first().waitFor();
	check((await page.locator(".list .row").count()) === seed.bakes.length + 1, "bake log works offline");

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
