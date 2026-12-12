# Baking calculator PWA design

Designed 2026-12-12 from an interview. v1 is built in this folder.

The goal is to replace the "Baking Calculator" Google Sheet with a phone app that you use in the kitchen. The app keeps the sheet's maths and drops the spreadsheet friction. It installs from GitHub Pages and works offline.

## Decisions from the interview

| Question | Answer |
| --- | --- |
| v1 jobs | Recipe scaling, bake log, protein blend. No step timeline. |
| Where data lives | On the phone, owned by the app. A one-tap export pushes recipes and the log to a Google Sheet. |
| Main device | Phone in the kitchen, often with floury hands. |
| Users | Only you. You share recipes as text or an image card. |
| How to scale | By flour weight, as the sheet does now. |
| Protein blend | Part of a recipe. The bake log saves the chosen blend. |
| Bake log extras | Photos, a 1 to 5 rating, fields filled from the recipe, and "bake again". |
| Method steps | A plain list of steps and durations, with no clock times. |
| Existing data | Claude imports all 12 recipe tabs, the log, and the flour list from the sheet. |
| Hosting | GitHub Pages from this repo. |

## Data shape

The app stores four collections in IndexedDB.

```ts
type Role = "flour" | "water" | "starter" | "salt" | "other";

type Flour = { id: string; name: string; proteinPct: number; pricePer100g: number };

type Recipe = {
	id: string;
	name: string;
	sourceUrl?: string;
	starterWaterFraction: number; // 0.5 for a 100% hydration starter
	ingredients: { name: string; grams: number; role: Role; note?: string }[];
	steps: { text: string; minutes?: number }[];
	kind: "bread" | "discard"; // discard recipes have no blend, protein or hydration controls
};

type Blend = {
	targetProteinPct: number;
	parts: { flourId: string; grams: number }[]; // the weights you type
};

type Bake = {
	id: string;
	recipeId: string | null; // null when the log names a recipe that has no tab
	recipeName: string; // snapshot of the recipe it is based on
	title?: string; // your own name for a variation, such as "Jalapeno cheddar"
	startedAt: string;
	bakedAt?: string;
	flourGrams: number; // sum of the typed blend weights, which includes the VWG
	hydrationPct?: number; // the old log leaves some blank
	blend?: Blend & { vwgGrams: number }; // snapshot; the app saves vwgGrams unrounded so the weighed grams come back to 0.01 g
	starterCondition?: string;
	proofNotes?: string;
	makingNotes?: string;
	bakingNotes?: string;
	resultNotes?: string;
	rating?: 1 | 2 | 3 | 4 | 5;
	photoIds: string[]; // photos are stored as separate blobs
};
```

Every field that ends in `Pct` holds a percent number, so `65` means 65%. Ids are lowercase slugs, such as `no-knead-1`. Times are local ISO strings with no zone, such as `2024-11-22T08:45`.

Each ingredient has a `role` so that the hydration maths does not depend on ingredient names. A bake copies the recipe values it used. If you edit a recipe later, old log entries stay correct. "Bake again" clones a `Bake` into a new entry.

## Data file format

The import's data file, the JSON backup, and the sheet export all use one format:

```json
{ "version": 2, "flours": [], "recipes": [], "bakes": [] }
```

Version 2 adds `kind` and `title` and gives blends weights. Restore still reads a version 1 file: recipes become `bread`, except `banana-bread-cc` and `sourdough-pancake`, which become `discard`, and version 1 blends are dropped.

The app starts empty. You load the import's `data/seed.json` once with Restore in Settings. `data/` is gitignored and is never deployed. The backup and the export leave out photos.

## Starting values on the Recipe screen

What you type on the Recipe screen is saved as that recipe's draft on every change. For a bread recipe the draft holds the blend rows (which flours and their weights), the target protein and the target hydration. For a discard recipe it holds the flour weight. The draft outlives leaving the screen, switching tabs and closing the app. Starting a bake does not clear it.

A recipe opens with its draft if it has one. Otherwise it opens with the blend, target protein and target hydration of its most recent bake, or a discard recipe with that bake's flour weight. With no bake, a bread recipe opens with white flour at the recipe's flour total, wholemeal and rye at 0 g, 12% protein, and the recipe's own true hydration, and a discard recipe opens at its own flour total. White, wholemeal and rye are found by flour name. One function, `startingValues` in `src/calc.js`, makes this choice.

Drafts are UI state, like the recipe sort. They live in localStorage under `bc.recipeDrafts`, keyed by recipe id, and are not in backups or the export. localStorage suits them because each input writes it at once, with no async write to lose when the app closes, and it needs no IndexedDB version change.

## Maths

These formulas are copied from the sheet. The numbers in the checks come from the `No Knead 1` and `Add Protein Calculator` tabs and become the first tests.

- **Scale.** `factor = blendFlour / recipeFlour`, where `blendFlour` is the sum of the typed blend weights (this already includes the VWG) and `recipeFlour` is the sum of the recipe's flour lines. Every ingredient is multiplied by `factor`.
- **True hydration.** `totalFlour = flour + starter × (1 − s)` and `totalWater = water + starter × s`, where `s` is `starterWaterFraction`. Check: 600 g flour, 227 g starter, and 397 g water give 713.5 g, 510.5 g, and 71.55%.
- **Water for a target hydration.** `water = totalFlour × target − starter × s`. Check: 75% gives 421.6 g.
- **Blend protein.** The protein % of the flour mix is the weighted average of each flour's protein %.
- **Vital wheat gluten.** This works like the sheet. The total of the weights you type stays fixed. Each flour shrinks by the same factor to make room for VWG. `vwg = total × (target − blendPct) / (vwgPct − blendPct)`, or 0 when the blend already meets the target. Each flour becomes `typed × (total − vwg) / total`. Check: 175 g white at 10.1%, 175 g wholemeal at 12.7% and 50 g rye at 13% (400 g at 11.6%), with a target of 12% and VWG at 75%, give 173.90 g, 173.90 g, 49.68 g and 2.52 g of VWG. VWG counts as flour in the hydration maths.
- **Running total.** Each blend line also shows the running total of the lines above it plus itself, in blend order with VWG last, so you can add flour to one bowl without taring the scale. Check: 173.90, 347.79, 397.48, 400.00.
- **Cost.** The sum of `grams × pricePer100g / 100`. The app also shows the price per 100 g.
- **Vitamin C range.** 0.02 g to 0.2 g for each kilogram of flour, as in the sheet.

The app rounds grams to 1 g. Salt, yeast, VWG, and vitamin C are rounded to 0.1 g.

## Screens

1. **Recipes.** A list of recipes, a search box and a sort: Recently opened (the default), Recently baked, or A to Z. The sort and the opened times are UI state in localStorage. Discard recipes are marked.
2. **Recipe.** For a bread recipe, one compact card: a row per blend flour with its short name and a gram field, a **+ flour** picker and a remove button, then target protein % and target hydration % on one line. The ingredient list replaces the flour lines with the blend's flours and VWG, each with its running total, and shows a muted Split line when the recipe has more than one flour line. A discard recipe has one flour-weight field instead, and no blend, protein or hydration. Then the steps, **Start bake**, **Share**, and a Bread/Discard toggle that is saved to the recipe.
3. **Bake log.** A list sorted by date or by rating, with a photo thumbnail for each bake. A bake with a title shows it, with "based on" the recipe in muted text. Under the date, a blend bake shows its typed weights, protein and hydration, such as "White 175 · Wholemeal 175 · Rye 50 · 12% protein · 75%", leaving out 0 g flours. A bake with no blend shows "450 g · 75%".
4. **Bake entry.** A read-only **Dough** card comes first. A blend bake lists each flour as weighed (the shrunk amount, to 0.01 g) with its share of the typed total, then the VWG, then "Protein 12% · Hydration 75%". A bake with no blend shows its flour weight and hydration instead. The rest of the recipe follows, scaled with the same functions as the Recipe screen from the bake's recipe and snapshot, so a flour's protein edited later does not change it. A bake whose recipe is missing has no ingredient list. Then a title, a Based on recipe picker, note fields, a rating, photos, and **Bake again**.
5. **Flours.** The flour list, with protein % and price for each flour.
6. **Settings.** Export to the sheet, a JSON backup and restore, and the Apps Script URL that the export uses.

## Kitchen details

- Tap targets are at least 48 px. Number fields use `inputmode="decimal"`.
- The Recipe screen holds a Screen Wake Lock, so the screen stays on.
- **Share** uses the Web Share API with a text list. It can also share a PNG card drawn on a canvas.
- Photos are resized to 1600 px JPEG before they are stored.
- The app calls `navigator.storage.persist()`. iOS can delete data from a site that is not installed, so the README tells you to install the app before you use it.

## Sheet export

A static PWA cannot write to Google Sheets without an OAuth client. The plan is a short Google Apps Script web app inside the sheet. The PWA sends the data to it with a POST request. The script then rewrites two clean tabs, `App Recipes` and `App Log`, and leaves your current tabs alone. You paste the script URL into **Settings** once. The URL is private to you, so it stays on the phone and is never committed. Export needs a connection. Everything else works offline.

## Stack

There is no build step. The app is `index.html`, plain ES modules, `manifest.webmanifest`, and a service worker that caches the app shell. It has no framework. Dependencies are vendored, so the app does not load anything from a CDN. A small Node test file checks the maths above.

## Not in v1

- A timeline with clock times, and reminders.
- Cloud sync, accounts, and other users.
- A live link to the sheet.

## Open questions

- Some recipe tabs, such as `Banana Bread (CC)` and `Detriot Style Dough`, may not have the same layout as `No Knead 1`. The import fixes them by hand and lists what it changed.
- Recipes without starter set `starterWaterFraction` to 0, and the starter row is left out.
