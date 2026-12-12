# Sheet export script

This Google Apps Script lets the baking calculator app copy its data into your "Baking Calculator" Google Sheet. You tap **Export** in the app and the script rewrites three tabs:

- `App Recipes` has one row for each ingredient of each recipe. The Kind column says `bread` or `discard`.
- `App Log` has one row for each bake, in the same columns as your Baking Log, plus a Title column after Recipe and a Rating column. Variations lists the blend: the grams you typed for each flour, the target protein and the grams of vital wheat gluten inside that total.
- `App Flours` has one row for each flour.

The script creates these tabs if they are missing. It clears them and writes them fresh on every export, so exporting twice gives the same result. It never changes any other tab. Photos are not exported.

## Set it up

You do this once. It takes about five minutes.

1. Open the "Baking Calculator" sheet in Google Sheets on a computer.
2. Click **Extensions > Apps Script**. A new tab opens with a code editor.
3. Delete the code that is already in `Code.gs`.
4. Open [`Code.gs`](Code.gs) from this folder, copy all of it, and paste it into the editor.
5. Click the save icon.
6. Click **Deploy > New deployment**.
7. Click the gear icon next to "Select type" and choose **Web app**.
8. Set **Execute as** to **Me**.
9. Set **Who has access** to **Anyone**.
10. Click **Deploy**.
11. Google asks you to authorize the script. Pick your account. If you see "Google hasn't verified this app", click **Advanced**, then **Go to (project name)**. This warning appears because you wrote the script yourself. Click **Allow**.
12. Copy the **Web app URL**. It ends in `/exec`.
13. On your phone, open the app, go to **Settings**, and paste the URL into the Apps Script URL field.
14. Tap **Export to sheet**. Check that the three `App` tabs appeared in the sheet.

## Keep the URL private

"Anyone" means anyone who has the URL can send data to the script. The script can only rewrite the three `App` tabs, but a stranger with the URL could still overwrite them. The URL is the only secret, so treat it like a password:

- Keep it in the app's Settings only.
- Never commit it to this repo or paste it into a file here.
- Do not share it in screenshots or messages.

If the URL leaks, go to **Deploy > Manage deployments**, archive the deployment, and make a new one. The new deployment has a new URL. Paste that into the app.

## Update the script

When `Code.gs` changes in this repo, paste the new code into the editor and save. Then go to **Deploy > Manage deployments**, click the pencil icon, set **Version** to **New version**, and click **Deploy**. The URL stays the same.

## What the app sends

The app sends a `POST` request with `Content-Type: text/plain`. The body is the app's data file without photos:

```json
{ "version": 2, "flours": [], "recipes": [], "bakes": [] }
```

The script replies with JSON:

```json
{ "ok": true, "counts": { "flours": 4, "recipes": 12, "bakes": 30 } }
```

If something is wrong it replies `{ "ok": false, "error": "..." }` and writes nothing. That happens when the version is not 2, an array is missing, a field has the wrong type, or another export is still running. A version 1 body comes from an old copy of the app, and the error says to open the app again so it updates, then export again.

Start and bake times are written as real sheet dates. Hydration and protein are written as percent numbers, so `0.7155` shows as `71.55%`.

## Run the tests

The tests load `Code.gs` in Node with fake Google services. They need Node 22 or newer.

```bash
cd apps/baking-calculator/apps-script
node --test test/rows.test.mjs
```
