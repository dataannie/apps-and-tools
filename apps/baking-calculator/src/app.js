import { ensureSeeded } from "./db.js";
import { h } from "./ui.js";
import recipesView from "./views/recipes.js";
import recipeView from "./views/recipe.js";
import bakesView from "./views/bakes.js";
import bakeView from "./views/bake.js";
import floursView from "./views/flours.js";
import settingsView from "./views/settings.js";

// Each view takes the route's captured params and resolves to { title, body }.
const routes = [
	{ path: /^\/?$/, view: recipesView, tab: "recipes" },
	{ path: /^\/recipe\/([^/]+)$/, view: recipeView, tab: "recipes", back: "#/", wakeLock: true },
	{ path: /^\/bakes$/, view: bakesView, tab: "bakes" },
	{ path: /^\/bake\/([^/]+)$/, view: bakeView, tab: "bakes", back: "#/bakes" },
	{ path: /^\/flours$/, view: floursView, tab: "flours" },
	{ path: /^\/settings$/, view: settingsView, tab: "settings" },
];

const main = document.getElementById("main");
const title = document.getElementById("title");
const back = document.getElementById("back");

let wakeLock = null;
let wantWakeLock = false;

async function holdWakeLock(want) {
	wantWakeLock = want;
	if (!want) {
		await wakeLock?.release();
		wakeLock = null;
		return;
	}
	if (wakeLock || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
	try {
		wakeLock = await navigator.wakeLock.request("screen");
		wakeLock.addEventListener("release", () => (wakeLock = null));
	} catch {
		// Low battery mode or a browser without permission. The app works without it.
	}
}
document.addEventListener("visibilitychange", () => holdWakeLock(wantWakeLock));

let renderCount = 0;

async function render() {
	const current = ++renderCount;
	const path = location.hash.slice(1) || "/";
	const route = routes.find((r) => r.path.test(path)) ?? routes[0];
	const params = (path.match(route.path) ?? []).slice(1).map(decodeURIComponent);
	let screen;
	try {
		screen = await route.view(...params);
	} catch (err) {
		screen = { title: "Not found", body: h("p", { class: "empty" }, err.message) };
	}
	if (current !== renderCount) return;
	document.title = `${screen.title} · Baking`;
	title.textContent = screen.title;
	back.hidden = !route.back;
	back.href = route.back ?? "#/";
	for (const tab of document.querySelectorAll(".tabs a")) {
		if (tab.dataset.tab === route.tab) tab.setAttribute("aria-current", "page");
		else tab.removeAttribute("aria-current");
	}
	main.replaceChildren(screen.body);
	window.scrollTo(0, 0);
	holdWakeLock(Boolean(route.wakeLock));
}

navigator.serviceWorker?.register("sw.js");
navigator.storage?.persist?.();
window.addEventListener("hashchange", render);

try {
	await ensureSeeded();
} catch (err) {
	main.replaceChildren(h("p", { class: "empty" }, `Could not load the starting recipes. ${err.message}`));
}
render();
