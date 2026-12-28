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
- **Members.** Organisers can add, rename and remove members, and make others organisers. Anyone can rename themselves. A group always keeps one organiser. Someone with expenses or payments can't be removed.
- **Your groups.** The home page lists the groups you've joined on this phone. Leaving a group only removes it from the phone.
- **Adding an expense.** Tap **Add expense** and type the amount on the calculator. It does `+`, `−`, `×` and `÷`, and shows the total as you go. Then add a title, category, date and who paid.
- **Splitting.** The split is even by default. Untick people to leave them out, or switch to **Exact amounts** and type each share. The shares must add up to the total. Odd cents go to the first people in the list.
- **Changing an expense.** Whoever added it, or an organiser, can edit or delete it. Everyone else can see it.
- **Currencies.** Each expense has a currency. For one that isn't the group's, choose **Keep in** its own currency, or **Convert** to the group's. Converting suggests today's rate and fills in the amount. Overwrite the amount with what your card charged, or type it if no rate is found.
- **Balances.** The Balances tab shows who owes what and a short list of payments that clear everyone. Each currency is worked out on its own. Converted expenses count in the group's currency.
- **Settling up.** Pay outside the app, then tap **Paid**. The people in a payment, or an organiser, can mark it paid, and tap **Undo** to bring it back. Paid payments stay in the list and count towards the balances.

## Exchange rates

Rates come from [Frankfurter](https://frankfurter.dev), which uses European Central Bank data. It doesn't cover every currency, such as VND, AED and FJD. For those, type the converted amount by hand.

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
