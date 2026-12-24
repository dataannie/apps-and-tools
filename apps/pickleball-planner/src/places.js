import { today } from '../public/dates.js';

/* Venue suggestions from the Google Places API. The key stays on the server. Without one, when Google
   can't be reached or after the day's limit, there are no suggestions and venues are typed by hand. */
const API = 'https://places.googleapis.com/v1/';
/* Google allows 10,000 free requests a month of each kind */
const DAILY_LIMIT = 300;
/* Places near Brisbane come first */
const NEAR = { circle: { center: { latitude: -27.47, longitude: 153.03 }, radius: 50000 } };

/* Counts one request, or returns false once the day's limit is reached */
async function allowed(db) {
	const { meta } = await db.prepare('INSERT INTO place_searches (day, used) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET used = used + 1 WHERE used < ?').bind(today(), DAILY_LIMIT).run();
	return meta.changes > 0;
}

async function google(db, key, fields, path, body) {
	if (!key || !(await allowed(db))) return {};
	try {
		const res = await fetch(API + path, {
			method: body ? 'POST' : 'GET',
			headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields },
			body: body && JSON.stringify(body),
			signal: AbortSignal.timeout(5000),
		});
		if (res.ok) return await res.json();
		console.error('Google Places', res.status, await res.text());
	} catch (err) {
		console.error('Google Places', err);
	}
	return {};
}

/* visit ties the requests for one venue together, so Google counts them as one search */
const token = visit => (/^[\w-]{1,36}$/.test(visit) ? visit : undefined);

export async function suggest(db, { GOOGLE_PLACES_KEY: key }, { typed, visit }) {
	const input = typeof typed === 'string' ? typed.trim().slice(0, 60) : '';
	if (input.length < 3) return [];
	const P = 'suggestions.placePrediction.';
	const { suggestions = [] } = await google(db, key, `${P}placeId,${P}structuredFormat.mainText.text,${P}structuredFormat.secondaryText.text`, 'places:autocomplete', {
		input, includedRegionCodes: ['au'], locationBias: NEAR, languageCode: 'en-AU', sessionToken: token(visit),
	});
	return suggestions.filter(s => s.placePrediction).map(({ placePrediction: { placeId, structuredFormat: f } }) => ({ id: placeId, name: f?.mainText?.text ?? '', area: f?.secondaryText?.text ?? '' }));
}

export async function address(db, { GOOGLE_PLACES_KEY: key }, { id, visit }) {
	if (!/^[\w-]{1,300}$/.test(id)) return '';
	const query = token(visit) ? `&sessionToken=${visit}` : '';
	const { formattedAddress = '' } = await google(db, key, 'formattedAddress', `places/${id}?languageCode=en-AU${query}`);
	return formattedAddress.replace(/, Australia$/, '');
}
