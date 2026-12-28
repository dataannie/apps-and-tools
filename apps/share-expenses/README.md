# Share expenses

> A phone app for a group to track and split shared costs, like a trip or a household.

| | |
|---|---|
| **Status** | 🚧 in progress |
| **Tags** | `web`, `finance` |
| **Stack** | HTML, JS modules, Cloudflare Workers, D1 |
| **Added** | 2026-12-28 |

## What it does

Anyone can create a group and share its code. People join with the code and pick their name from the list. There are no accounts. The app follows the phone's light or dark setting.

- **Your name.** The app asks for your name once, the first time you create a group. It is kept on the phone. Change it from the cog at the top right. That renames you in every group you've joined, unless a group already has someone with that name.
- **Theme.** The cog also sets System, Light or Dark. It is remembered on the phone.
- **Groups.** Creating a group takes a name, an icon and a main currency. The icon is any emoji, typed or picked from the phone's emoji keyboard. You become the group's organiser.
- **Currencies.** Pick the other currencies members can use. An organiser can change them later, except one that an expense already uses.
- **Group link.** Every group has its own link that can't be guessed. **Share link** and **Copy link** are in the group details. Opening it takes a member to the group, and anyone else to the join step. The code still works too.
- **Joining.** Enter the code or open the link, then pick your name. If you aren't listed, add it.
- **Code tries.** After 5 wrong codes, each further try has to wait longer. A right code clears the count.
- **Members.** Organisers can add, rename and remove members, and make others organisers. Anyone can rename themselves. A group always keeps one organiser. Someone with expenses or payments can't be removed.
- **Your groups.** The home page lists the groups you've joined on this phone. Leaving a group only removes it from the phone.
- **Adding an expense.** Tap **+** and type the amount on the calculator. It does `+`, `−`, `×` and `÷`, and shows the total as you go. The arrow key moves to the next step. Then add a title, category and who paid. The date is the day it is added.
- **Splitting.** The split is even by default. Untick people to leave them out, or tap an amount to type an exact share. The shares must add up to the total. Odd cents go to the first people in the list.
- **Reset.** Once the split has been changed, Reset puts everyone back in with an equal share.
- **Receipts.** An expense can have one receipt photo, taken with the camera or picked from the phone. The phone shrinks it before upload. Group members can open it from the expense. Whoever added the expense, or an organiser, can replace or remove it from Edit. Deleting the expense deletes the receipt. Receipts need the storage set up under Hosting.
- **Changing an expense.** Whoever added it, or an organiser, can edit or delete it from the Timeline. Everyone else can see it.
- **Converting.** For a currency that isn't the group's, choose to convert it. Converting suggests today's rate. Tap **Counts as** to type what your card charged, or **Use rate** to go back to the suggestion.
- **Balances.** The Balances tab shows what you are owed or owe in each currency, and a short list of payments that clear everyone. Converted expenses count in the group's currency. Summary, Your payments and Others can each be collapsed.
- **Settling up.** Pay outside the app, then tap **Paid**. The people in a payment, or an organiser, can mark it paid, and tap **Undo** to bring it back. Paid payments stay in the list and count towards the balances.
- **Timeline.** Expenses and payments by day. Each day is a section that starts closed, and one button opens or closes them all.
- **Done marks.** Tap **I'm done adding** when you've added all your expenses, and **Undo** to take it back. The group page shows who it is still waiting on.
- **Status.** Each group is Active, Ready to settle, Settled or Archived. It is Active until it has an expense and everyone is done, then Ready to settle, then Settled once nothing is left to pay. Changing an expense clears the done marks, so the group goes back to Active.
- **Archiving.** An organiser can archive a group and unarchive it later from the group details. An archived group is read-only and can't be joined.
- **Filters.** The home page lists every group with its status. Tap a status to show only those groups.

## Exchange rates

Rates come from [Frankfurter](https://frankfurter.dev), which uses European Central Bank data. It doesn't cover every currency, such as VND, AED and FJD. For those, type the converted amount by hand.

## How to run

You need Node 22.13 or later.

```bash
cd apps/share-expenses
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
| Database | `share-expenses` | `share-expenses-test` |

The page shows "Test version" at the top on a test link. The database tables are created and updated on the first request, so there are no migrations to run by hand.

### Sample data

A test link can load sample groups, so someone can click around without making their own. On a phone with no groups, the home page has **Try with sample groups**. Settings has **Start again**, which replaces the groups on that phone with a fresh copy.

- Each visitor gets their own copy, so changes don't show to anyone else.
- The groups cover every status, several currencies kept and converted, uneven splits, people left out, every category, payments made and payments still owing, and someone still adding expenses.
- Everything is dated before today, counted back from when the copy is made.
- Copies older than a week are removed the next time someone loads one.
- The live app can't load sample data. The server only allows it when `APP_ENV` is `test`, which is the value test links get from `wrangler.jsonc`.

To try it locally, run `npx wrangler dev --var APP_ENV:test`.

### Set up Cloudflare

1. In [D1](https://dash.cloudflare.com/?to=/:account/workers/d1), create the databases `share-expenses` and `share-expenses-test`.
2. Copy each database's ID into [`wrangler.jsonc`](wrangler.jsonc). The real one goes in the main `d1_databases`, and the test one goes under `previews`.
3. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create an application from this GitHub repository with these settings:

| Setting | Value |
|---|---|
| Name | `share-expenses` |
| Production branch | `main` |
| Root directory | `apps/share-expenses` |
| Build command | Leave empty |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Build watch paths | `apps/share-expenses/*` |

Cloudflare fills in the repository's name, so change it to `share-expenses`. It must match the name in `wrangler.jsonc`. Write the root directory without a leading slash, in both the production and the preview build settings. Turn on Preview URLs for the Worker, or test links aren't created. Test links look like `<id>-share-expenses.<account>.workers.dev`. A Worker's settings apply to every branch it builds, so a branch that doesn't have the folder yet fails with "root directory not found".

Database IDs aren't secret, so they are kept in `wrangler.jsonc`. Test links share the test database, so only put made-up names and costs in them.

### Receipt storage

Receipt photos are kept in [R2](https://dash.cloudflare.com/?to=/:account/r2/overview), not in the database. A photo is about 300 KB after the phone shrinks it, so the free 10 GB holds tens of thousands.

1. In R2, create the buckets `share-expenses-receipts` and `share-expenses-receipts-test`.
2. In [`wrangler.jsonc`](wrangler.jsonc), the real bucket is under `r2_buckets`, and the test one is under `previews`.

Until the buckets exist the app hides the receipt button. Test links share the test bucket, so only upload made-up receipts.
