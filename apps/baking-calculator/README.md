# Baking Calculator

> A phone app for the kitchen that replaces the "Baking Calculator" Google Sheet. It scales recipes, plans protein blends and keeps a bake log, all offline.

| | |
|---|---|
| **Status** | 🚧 in progress |
| **Tags** | `web`, `cooking` |
| **Stack** | HTML, JS modules, IndexedDB, service worker |
| **Added** | 2026-12-12 |

## What it does

- **Recipes.** Type a flour weight and every ingredient scales with it. The recipe flour is the sum of all flour lines, not the flour in the starter. The screen shows the true hydration, counting the starter. You can set a target hydration and the water changes to match.
- **Protein blend.** Mix flours by share and set a target protein. The app works out the vital wheat gluten to add, the cost, and the price per 100 g. The blend is saved with the recipe.
- **Bake log.** **Start bake** copies the flour weight, hydration and blend into a new log entry. Each entry has notes, a 1 to 5 rating and photos. **Bake again** starts a new entry from an old one.
- **Flours.** Your flours, with protein % and price per 100 g.
- **Settings.** Export to the Google Sheet, save or restore a JSON backup, and check storage.

The Recipe screen keeps the phone screen on. **Share** sends the scaled recipe as text or as a PNG card.

The design is in [`ideas/baking-calculator.md`](../../ideas/baking-calculator.md).

## Install it on your phone first

iOS can delete data from a website that is not installed. Install the app before you rely on it:

1. Open the app's GitHub Pages URL in Safari.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the home screen. **Settings** then shows "Storage is persistent".

## How to run

It needs no build and no install. Serve the folder and open it:

```bash
cd apps/baking-calculator
python3 -m http.server 8000
# open http://localhost:8000
```

On first run the app loads `data/seed.json` into the browser's IndexedDB. After that, your data lives on the device.

### Tests

The maths and data checks need only Node 22 or later:

```bash
node --test 'test/*.test.js'
```

- `test/calc.test.js` checks the sheet's numbers, such as 71.55% hydration for No Knead 1 and 2.52 g of gluten for 400 g at 11.6% to reach 12%.
- `test/data.test.js` checks that `data/seed.json` is a valid data file, and that bad files are rejected with a clear message.
- `test/shell.test.js` checks that the service worker caches every module and icon.

The smoke test drives the real app in headless Chromium with iPhone emulation. It needs Playwright:

```bash
npm install && npx playwright install chromium   # once
node scripts/smoke.mjs
node scripts/smoke.mjs --shots /tmp/shots         # also saves screenshots
```

It starts its own server. It scales No Knead 1 to 400 g and expects 151 g of starter. It starts a bake, rates it, adds a photo, reloads, and checks that everything is still there. It also tests the export request and then loads the app with the network off.

## Configuration

- **Apps Script URL.** Paste it in **Settings**. It stays on the phone and is never committed. The script is in [`apps-script/`](apps-script/), which explains how to deploy it. Export needs a connection. Everything else works offline.
- **Icons.** `node scripts/make-icons.mjs` redraws the PNGs in `icons/`.

## Notes

- **Updating the app.** The service worker serves the cached copy first. When you change any file, bump `CACHE` in `sw.js` (for example `baking-calculator-v2`). If you don't, phones keep the old version.
- **Data format.** The seed, the backup and the sheet export all use `{ "version": 1, "flours", "recipes", "bakes" }`. `src/db.js` checks a file before it loads it. Backups and exports leave out photos.
- **Amounts that are not grams.** An ingredient whose note says "amount in tsp", "amount in ml" or "amount is a count" shows that unit instead of grams.
- **Vital wheat gluten.** The blend uses the flour with id `vital-wheat-gluten`. Without it, the app assumes 75% protein.
- **Bake again** keeps the recipe, flour weight, hydration, blend, and proof, making and baking notes. It clears the baked time, rating, starter condition, result and photos.
- You can't add or edit recipes in the app yet. To change them, edit a backup file and restore it.
