# Pickleball Planner

> A phone app for a pickleball group to vote on times, see who is playing, manage extra players and split court costs.

| | |
|---|---|
| **Status** | 🚧 in progress |
| **Tags** | `web`, `sports` |
| **Stack** | HTML, JS modules, Cloudflare Workers, D1 |
| **Added** | 2026-12-24 |

## What it does

So far, the app opens on a phone, creates its database tables and shows if the database is connected.

[`docs/spec.md`](docs/spec.md) describes the full app. [`docs/prototype.html`](docs/prototype.html) shows the layout and flow. Download it and open it in a browser to click through it.

## How to run

You need Node 22.13 or later.

```bash
cd apps/pickleball-planner
npm install
npm start
# open http://localhost:8787
```

This uses a database on your computer, not the ones on Cloudflare.

### Tests

```bash
npm test
```

The tests need no install. They run against an in-memory database.

## Hosting

The app runs on Cloudflare's free plan, with one database for real data and one for testing.

| | Real app | Test links |
|---|---|---|
| Built from | `main` | Pull request branches |
| Database | `pickleball-planner` | `pickleball-planner-test` |

All test links share the test database. The page shows "Test version" at the top on a test link.

### Set up Cloudflare

1. In [D1](https://dash.cloudflare.com/?to=/:account/workers/d1), create the databases `pickleball-planner` and `pickleball-planner-test`.
2. Copy each database's ID into [`wrangler.jsonc`](wrangler.jsonc). The real one goes in the main `d1_databases`, and the test one goes under `previews`.
3. Merge the change to `main`.
4. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create an application from this GitHub repository with these settings:

| Setting | Value |
|---|---|
| Name | `pickleball-planner` |
| Production branch | `main` |
| Root directory | `apps/pickleball-planner` |
| Build command | Leave empty |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Build watch paths | `apps/pickleball-planner/*` |

The name must match the one in `wrangler.jsonc`, or the build fails.

## Configuration

There are no keys or codes yet. Database IDs aren't secret, so they are kept in `wrangler.jsonc`.

## Notes

- **Database tables.** The server creates and updates the tables itself, on the first request after a deploy. To change them, add an entry to `MIGRATIONS` in [`src/schema.js`](src/schema.js). Don't edit an entry that has been deployed.
- **Fonts.** Bebas Neue and Inter are in `public/fonts/` with their licences, so phones don't contact Google to load them.
