# Shared costs

> A phone app for a group to track and split shared costs, like a trip or a household.

| | |
|---|---|
| **Status** | 🚧 in progress |
| **Tags** | `web`, `finance` |
| **Stack** | HTML, JS modules, Cloudflare Workers, D1 |
| **Added** | 2026-12-28 |

## What it does

Anyone can create a group and share its code. People join with the code and pick their name from the list. There are no accounts.

- **Groups.** Creating a group takes a name, a home currency and your name. You become its organiser.
- **Joining.** Enter the code, or open the invite link, then pick your name. If you aren't listed, add it.
- **Code tries.** After 5 wrong codes, each further try has to wait longer. A right code clears the count.
- **Members.** Organisers can add, rename and remove members, and make others organisers. Anyone can rename themselves. A group always keeps one organiser.
- **Your groups.** The home page lists the groups you've joined on this phone. Leaving a group only removes it from the phone.

## How to run

You need Node 22.13 or later.

```bash
cd apps/shared-costs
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
| Database | `shared-costs` | `shared-costs-test` |

The page shows "Test version" at the top on a test link.

### Set up Cloudflare

1. In [D1](https://dash.cloudflare.com/?to=/:account/workers/d1), create the databases `shared-costs` and `shared-costs-test`.
2. Copy each database's ID into [`wrangler.jsonc`](wrangler.jsonc). The real one goes in the main `d1_databases`, and the test one goes under `previews`.
3. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create an application from this GitHub repository with these settings:

| Setting | Value |
|---|---|
| Name | `shared-costs` |
| Production branch | `main` |
| Root directory | `apps/shared-costs` |
| Build command | Leave empty |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Build watch paths | `apps/shared-costs/*` |

Cloudflare fills in the repository's name, so change it to `shared-costs`. It must match the name in `wrangler.jsonc`.

Database IDs aren't secret, so they are kept in `wrangler.jsonc`. Test links share the test database, so only put made-up names and costs in them.
