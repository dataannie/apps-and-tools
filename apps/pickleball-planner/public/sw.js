/* Keeps the app's files on the phone, so it opens without reception. The server's copy always comes first,
   and the phone's is used when there's no answer. Requests to /api/ are left alone. */
const NAME = 'planner', WAIT = 4000;
const FILES = [
	'/',
	'/add-player.js',
	'/api.js',
	'/app.js',
	'/back.js',
	'/browse.js',
	'/calendar.js',
	'/cancel.js',
	'/clock.js',
	'/combo.js',
	'/costs.js',
	'/dates.js',
	'/draw.js',
	'/fonts/bebas-neue-400.woff2',
	'/fonts/inter-400.woff2',
	'/fonts/inter-700.woff2',
	'/form.js',
	'/group.js',
	'/groups.js',
	'/hold.js',
	'/host-full.js',
	'/host-rank.js',
	'/host-rounds.js',
	'/host-score.js',
	'/host-setup.js',
	'/host-store.js',
	'/host-timer.js',
	'/icons.js',
	'/host.css',
	'/host.js',
	'/icons/apple-touch-icon.png',
	'/icons/icon-192.png',
	'/icons/icon-512.png',
	'/icons/icon.svg',
	'/join.js',
	'/links.js',
	'/manifest.webmanifest',
	'/messages.js',
	'/my-score.js',
	'/my-stats.js',
	'/places.js',
	'/players.js',
	'/ranks.js',
	'/results.js',
	'/rounds.js',
	'/routes.js',
	'/scores.js',
	'/session-form.js',
	'/sessions.js',
	'/share.js',
	'/state.js',
	'/stats-table.js',
	'/stats.js',
	'/styles.css',
	'/ui.js',
	'/venues.js',
	'/votes.js',
	'/wheel.js',
	'/words.js',
];

self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function answer(request) {
	const cache = await caches.open(NAME), key = request.mode === 'navigate' ? '/' : request;
	const fresh = fetch(request).then(res => {
		if (res.ok && !res.redirected) cache.put(key, res.clone());
		return res;
	});
	const saved = await cache.match(key);
	if (!saved) return fresh;
	// With weak reception, don't wait long
	return Promise.race([fresh.catch(() => saved), new Promise(done => setTimeout(done, WAIT, saved))]);
}
self.addEventListener('fetch', e => {
	const { origin, pathname } = new URL(e.request.url);
	if (e.request.method === 'GET' && origin === location.origin && !pathname.startsWith('/api/')) e.respondWith(answer(e.request));
});
