// Cache-first app shell. Bump CACHE whenever a file below changes, or phones keep the old copy.
const CACHE = "baking-calculator-v1";
const SHELL = [
	"./",
	"index.html",
	"styles.css",
	"manifest.webmanifest",
	"src/app.js",
	"src/calc.js",
	"src/db.js",
	"src/ui.js",
	"src/views/bake.js",
	"src/views/bakes.js",
	"src/views/flours.js",
	"src/views/recipe.js",
	"src/views/recipes.js",
	"src/views/settings.js",
	"icons/apple-touch-icon.png",
	"icons/icon-192.png",
	"icons/icon-512.png",
	"icons/icon-maskable-512.png",
	"data/seed.json",
];

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith("baking-calculator-") && k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== "GET" || url.origin !== location.origin) return;
	event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(event.request)));
});
