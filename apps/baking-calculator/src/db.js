// The only module that touches IndexedDB. Data files are parsed and validated here and trusted everywhere else.

const DB_NAME = "baking-calculator";
const DATA_STORES = ["flours", "recipes", "bakes"];
const ROLES = ["flour", "water", "starter", "salt", "other"];
const KINDS = ["bread", "discard"];
// Version 1 files have no kind. These two recipes from the sheet are discard recipes.
const V1_DISCARD = new Set(["banana-bread-cc", "sourdough-pancake"]);
const LOCAL_ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;

// Version 1 recipes become bread, except the sheet's two discard recipes. Version 1 blends (shares, not grams) are dropped.
const V1_UPGRADES = {
	recipes: ({ blend, ...r }) => ({ ...r, kind: V1_DISCARD.has(r.id) ? "discard" : "bread" }),
	bakes: ({ blend, ...b }) => b,
};

let dbPromise;

// Database version 1 holds data file version 1 records. Version 2 upgrades them in place, as Restore does for a file.
function open() {
	dbPromise ??= new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, 2);
		req.onupgradeneeded = (event) => {
			if (event.oldVersion < 1) {
				for (const name of [...DATA_STORES, "photos"]) req.result.createObjectStore(name, { keyPath: "id" });
			}
			if (event.oldVersion === 1) {
				for (const [name, upgrade] of Object.entries(V1_UPGRADES)) {
					const store = req.transaction.objectStore(name);
					store.getAll().onsuccess = (e) => e.target.result.forEach((item) => store.put(upgrade(item)));
				}
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	return dbPromise;
}

const result = (req) =>
	new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

async function read(name, fn) {
	const db = await open();
	return result(fn(db.transaction(name).objectStore(name)));
}

// Resolves once the transaction has committed, so a reload straight after never loses the write.
async function write(names, fn) {
	const db = await open();
	const tx = db.transaction(names, "readwrite");
	const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]));
	fn(stores);
	return new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = tx.onabort = () => reject(tx.error);
	});
}

export const getAll = (name) => read(name, (s) => s.getAll());
export const get = (name, id) => read(name, (s) => s.get(id));
export const count = (name) => read(name, (s) => s.count());
export const put = (name, value) => write([name], (s) => s[name].put(value));
export const remove = (name, id) => write([name], (s) => s[name].delete(id));

// A photo is { blob, thumb }: the 1600 px JPEG and a small copy for lists.
export async function savePhoto({ blob, thumb }) {
	const id = `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
	await write(["photos"], (s) => s.photos.put({ id, blob, thumb }));
	return id;
}

export const getPhoto = (id) => get("photos", id);

export function deleteBake(bake) {
	return write(["bakes", "photos"], (s) => {
		s.bakes.delete(bake.id);
		for (const id of bake.photoIds) s.photos.delete(id);
	});
}

export async function exportData() {
	const [flours, recipes, bakes] = await Promise.all(DATA_STORES.map(getAll));
	return { version: 2, flours, recipes, bakes };
}

// Replaces flours, recipes and bakes with the file's contents. Photos are left alone.
export async function importData(raw) {
	const data = parseDataFile(raw);
	await write(DATA_STORES, (s) => {
		for (const name of DATA_STORES) {
			s[name].clear();
			for (const item of data[name]) s[name].put(item);
		}
	});
	return { flours: data.flours.length, recipes: data.recipes.length, bakes: data.bakes.length };
}

export class DataFileError extends Error {}

const fail = (path, what) => {
	throw new DataFileError(`${path} ${what}.`);
};
const isText = (v) => typeof v === "string" && v.trim() !== "";
const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

function text(obj, key, path) {
	return isText(obj[key]) ? obj[key] : fail(`${path}.${key}`, "must be text");
}
function number(obj, key, path) {
	return isNumber(obj[key]) ? obj[key] : fail(`${path}.${key}`, "must be a number");
}
function localIso(obj, key, path) {
	return typeof obj[key] === "string" && LOCAL_ISO.test(obj[key])
		? obj[key]
		: fail(`${path}.${key}`, "must look like 2024-11-22T08:45");
}
// A blank cell from the sheet arrives as "" and means the same as a missing field.
const optional = (check) => (obj, key, path) => (obj[key] == null || obj[key] === "" ? undefined : check(obj, key, path));
const optText = optional(text);
const optNumber = optional(number);
const optIso = optional(localIso);

function list(value, path, parseItem) {
	if (!Array.isArray(value)) fail(path, "must be a list");
	return value.map((item, i) => {
		if (item === null || typeof item !== "object") fail(`${path}[${i}]`, "must be an object");
		return parseItem(item, `${path}[${i}]`);
	});
}

function textList(value, path) {
	if (value == null) return [];
	return Array.isArray(value) && value.every(isText) ? value : fail(path, "must be a list of text ids");
}

function uniqueIds(items, path) {
	const seen = new Set();
	for (const { id } of items) {
		if (seen.has(id)) fail(path, `has the id "${id}" twice`);
		seen.add(id);
	}
}

// Drops keys whose value is undefined, so stored records only hold the fields they have.
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

const parseFlour = (f, path) => ({
	id: text(f, "id", path),
	name: text(f, "name", path),
	proteinPct: number(f, "proteinPct", path),
	pricePer100g: number(f, "pricePer100g", path),
});

function parseRecipe(r, path) {
	return compact({
		id: text(r, "id", path),
		name: text(r, "name", path),
		sourceUrl: optText(r, "sourceUrl", path),
		starterWaterFraction: number(r, "starterWaterFraction", path),
		ingredients: list(r.ingredients, `${path}.ingredients`, (i, ip) =>
			compact({
				name: text(i, "name", ip),
				grams: number(i, "grams", ip),
				role: ROLES.includes(i.role) ? i.role : fail(`${ip}.role`, `must be one of ${ROLES.join(", ")}`),
				note: optText(i, "note", ip),
			}),
		),
		steps: list(r.steps ?? [], `${path}.steps`, (st, sp) =>
			compact({ text: text(st, "text", sp), minutes: optNumber(st, "minutes", sp) }),
		),
		kind: KINDS.includes(r.kind) ? r.kind : fail(`${path}.kind`, `must be one of ${KINDS.join(", ")}`),
	});
}

function parseBake(b, path) {
	const rating = b.rating == null ? undefined : [1, 2, 3, 4, 5].includes(b.rating) ? b.rating : fail(`${path}.rating`, "must be 1 to 5");
	const notes = ["starterCondition", "proofNotes", "makingNotes", "bakingNotes", "resultNotes"];
	return compact({
		id: text(b, "id", path),
		recipeId: b.recipeId == null || b.recipeId === "" ? null : text(b, "recipeId", path),
		recipeName: text(b, "recipeName", path),
		title: optText(b, "title", path),
		startedAt: localIso(b, "startedAt", path),
		bakedAt: optIso(b, "bakedAt", path),
		flourGrams: number(b, "flourGrams", path),
		hydrationPct: optNumber(b, "hydrationPct", path),
		blend:
			b.blend == null
				? undefined
				: {
						targetProteinPct: number(b.blend, "targetProteinPct", `${path}.blend`),
						parts: list(b.blend.parts, `${path}.blend.parts`, (p, pp) => ({ flourId: text(p, "flourId", pp), grams: number(p, "grams", pp) })),
						vwgGrams: number(b.blend, "vwgGrams", `${path}.blend`),
					},
		...Object.fromEntries(notes.map((k) => [k, optText(b, k, path)])),
		rating,
		photoIds: textList(b.photoIds, `${path}.photoIds`),
	});
}

function upgradeV1(data) {
	const each = (items, fn) => (Array.isArray(items) ? items.map((x) => (x !== null && typeof x === "object" ? fn(x) : x)) : items);
	return { ...data, version: 2, recipes: each(data.recipes, V1_UPGRADES.recipes), bakes: each(data.bakes, V1_UPGRADES.bakes) };
}

export function parseDataFile(raw) {
	let data;
	try {
		data = typeof raw === "string" ? JSON.parse(raw) : raw;
	} catch {
		throw new DataFileError("The file is not valid JSON.");
	}
	if (data === null || typeof data !== "object") fail("The file", "must be a JSON object");
	if (data.version === 1) data = upgradeV1(data);
	if (data.version !== 2) fail("version", "must be 1 or 2");
	const flours = list(data.flours, "flours", parseFlour);
	const recipes = list(data.recipes, "recipes", parseRecipe);
	const bakes = list(data.bakes, "bakes", parseBake);
	uniqueIds(flours, "flours");
	uniqueIds(recipes, "recipes");
	uniqueIds(bakes, "bakes");
	return { version: 2, flours, recipes, bakes };
}
