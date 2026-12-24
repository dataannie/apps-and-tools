# Baking Calculator

> A phone app for the kitchen that replaces the "Baking Calculator" Google Sheet. It scales recipes, plans protein blends and keeps a bake log, all offline.

| | |
|---|---|
| **Status** | 🚧 in progress |
| **Tags** | `web`, `cooking` |
| **Stack** | HTML, JS modules, IndexedDB, service worker |
| **Added** | 2026-12-12 |

## What it does

- **Recipes.** A search box and a sort: Recently opened (the default), Recently baked, or A to Z. Discard recipes are marked "Discard".
- **Bread recipes.** The top card has one row per flour in the blend, with the grams you type. **+ flour** adds another flour from your list, and × removes a row. Below them are the target protein % and target hydration %. When the hydration differs from the recipe's own, a ↺ icon inside the box puts it back. The recipe scales by the total you type, as the sheet does, and that total includes the vital wheat gluten. The ingredient list shows each flour and the VWG to 2 decimals, each with a running total (Σ) so you can weigh into one bowl without taring. The water is set for the target hydration, counting the starter and the VWG. When a recipe has more than one flour line, such as a levain and a main dough, a muted Split line shows how the flour divides. The card also shows the mix's protein before VWG, the cost and the price per 100 g.
- **Starting values.** What you type on a recipe stays in its boxes: the blend rows, protein and hydration, or a discard recipe's flour weight. They survive leaving the screen, switching tabs and closing the app, and **Start bake** keeps them. A recipe you have not typed in opens with the blend, protein and hydration of its most recent bake. With no bake, it opens with white flour at the recipe's flour weight, wholemeal and rye at 0 g, 12% protein and the recipe's own hydration. A bake from the old log has no blend, so its flour weight goes to white flour.
- **Discard recipes.** Banana bread, pancakes and the like scale by one flour-weight field and show no blend, protein or hydration. They start at the weight you last typed, else the last bake's flour weight. A toggle at the bottom of the Recipe screen switches a recipe between Bread and Discard.
- **Bake log.** **Start bake** copies the flour weight, hydration and blend into a new log entry. Each entry opens with a **Dough** card: each flour as weighed, to 0.01 g, with its share of the blend, the vital wheat gluten, the protein and hydration, then the rest of the recipe scaled to the bake. A bake from the old log shows its flour weight and hydration, and the scaled recipe if it has one. Each entry also has a Based on recipe picker, an optional title for a variation (such as "Jalapeno cheddar"), notes, a 1 to 5 rating and photos. The log shows the title with "based on" the recipe, and a line such as "White 175 · Wholemeal 175 · Rye 50 · 12% protein · 75%" with the weights you typed. **Bake again** starts a new entry from an old one.
- **Flours.** Your flours, with protein % and price per 100 g.
- **Settings.** Export to the Google Sheet, save or restore a JSON backup, and check storage.

The Recipe screen keeps the phone screen on. **Share** sends the scaled recipe as text or as a PNG card.

The design is in [`DESIGN.md`](DESIGN.md).

## Live app

https://dataannie.github.io/apps-and-tools/baking-calculator/

It deploys from `main` via [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml). The site has no recipes or bakes in it. You load your own data on the phone.

## Install it on your phone first

iOS can delete data from a website that is not installed. Install the app before you rely on it:

1. Open the live app URL in Safari.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the home screen. **Settings** then shows "Storage is persistent".

## Load your data

Your recipes and bake log are not in this repo. `data/` is gitignored and is never deployed. To load them:

1. Put the Google Sheets API responses in `data/raw/`. That folder is gitignored too.
2. Run `node scripts/import-sheet.mjs`. It writes `data/seed.json`.
3. Copy `data/seed.json` to your phone, for example with AirDrop or Files.
4. In the app, open **Settings** and tap **Restore**, then pick the file.

You only do this once. After that, your data lives on the phone. Save a backup from **Settings** now and then.

An empty app shows a **Restore data** button that takes you to **Settings**.

## How to run

It needs no build and no install. Serve the folder and open it:

```bash
cd apps/baking-calculator
python3 -m http.server 8000
# open http://localhost:8000
```

The app starts empty. Use **Settings** > **Restore** with `test/fixtures/sample.json` to try it with sample data.

### Tests

The maths and data checks need only Node 22 or later:

```bash
npm test
```

- `test/calc.test.js` checks the sheet's numbers, such as 71.55% hydration for 600 g flour, 227 g starter and 397 g water, and the sheet's blend: 175 g white, 175 g wholemeal and 50 g rye at 12% become 173.90 g, 173.90 g, 49.68 g and 2.52 g of gluten, with running totals 173.90, 347.79, 397.48 and 400.00. It also checks how a blend replaces the flour lines, discard scaling, a bake's weighed grams and ingredients, and the starting values: a draft wins over the last bake, which wins over the recipe's defaults.
- `test/data.test.js` checks that `test/fixtures/sample.json` is a valid data file, that a version 1 file is upgraded, and that bad files are rejected with a clear message.
- `test/shell.test.js` checks that the service worker caches every module and icon, and nothing from `data/`.
- `apps-script/test/rows.test.mjs` checks the rows that the Apps Script writes to the sheet.

The tests never read `data/`. They use `test/fixtures/sample.json`, which holds made-up sample recipes, flours and bakes.

The smoke test drives the real app in headless Chromium with iPhone emulation. It needs Playwright:

```bash
npm install && npx playwright install chromium   # once
node scripts/smoke.mjs
node scripts/smoke.mjs --shots /tmp/shots         # also saves screenshots
node scripts/smoke.mjs --shots /tmp/dark --dark   # screenshots in dark mode
```

It starts its own server with `apps/` as the web root and opens `/baking-calculator/`, as GitHub Pages does. That proves the service worker scope, the manifest and every fetch work under a subpath. It checks the empty screens, then restores the sample fixture through the **Restore** file input. It checks the three recipe sorts and the starting values from the last bake. It types the sheet's 175/175/50 g blend into Sample Sourdough and expects 173.90 g, 173.90 g, 49.68 g, 2.52 g of VWG, the running totals, 151 g of starter and 281 g of water. It edits the blend, protein and hydration, goes to the Bake log and back, reloads, and expects the same values, and does the same for a discard recipe's flour weight. It checks that a discard recipe hides the blend, protein and hydration, and the Bread/Discard toggle. It starts a bake, checks the Dough card's 173.90 g, 173.90 g, 49.68 g and 2.52 g, 12% protein, 75% hydration and the scaled starter, water and salt, and the log row's blend line. It gives it a title and a Based on recipe, rates it, adds a photo, reloads, and checks that everything is still there. It also tests the export request and then loads the app with the network off. It fails if the app requests anything outside `/baking-calculator/` or anything in `data/`, or if a screen is wider than the phone.

## Configuration

- **Apps Script URL.** Paste it in **Settings**. It stays on the phone and is never committed. The script is in [`apps-script/`](apps-script/), which explains how to deploy it. Export needs a connection. Everything else works offline.
- **Icons.** `node scripts/make-icons.mjs` redraws the PNGs in `icons/`.

## Notes

- **Updating the app.** The service worker serves the cached copy first. Bump `CACHE` in `sw.js` on each deploy (for example `baking-calculator-v5` to `baking-calculator-v6`). If you don't, phones keep the old version.
- **Data format.** The import's `data/seed.json`, the backup and the sheet export all use `{ "version": 2, "flours", "recipes", "bakes" }`. `src/db.js` checks a file before it loads it. Restore still reads a version 1 backup: its recipes become bread, except `banana-bread-cc` and `sourdough-pancake`, which become discard, and its blends are dropped. Backups and exports leave out photos.
- **UI state.** The recipe sort, when you last opened each recipe and what you last typed on each recipe stay in the browser's localStorage. They are not in backups.
- **Amounts that are not grams.** An ingredient whose note says "amount in tsp", "amount in ml" or "amount is a count" shows that unit instead of grams.
- **Vital wheat gluten.** The blend uses the flour with id `vital-wheat-gluten`. Without it, the app assumes 75% protein. White, wholemeal and rye are found by name, so a flour named "Strong White Bread Flour" is the white flour and shows as "White flour".
- **Bake again** keeps the recipe, title, flour weight, hydration, blend, and proof, making and baking notes. It clears the baked time, rating, starter condition, result and photos.
- You can't add or edit recipes in the app yet. To change them, edit a backup file and restore it.
