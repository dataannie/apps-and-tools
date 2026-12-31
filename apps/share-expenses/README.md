# Share expenses

> A phone app for a group to track and split shared costs, like a trip or a household.

| | |
|---|---|
| **Status** | ✅ working |
| **Tags** | `web`, `finance` |
| **Stack** | HTML, JS modules, Cloudflare Workers, D1 |
| **Added** | 2026-12-28 |

## What it does

Everyone opens the app with one shared app code and picks their name from the list, or adds it. There are no accounts and no PINs, so anyone with the app code can pick any name. Signed-in people can create groups, and see only the groups they're in. An organiser adds the people. A separate admin code sees every group, can do what an organiser can in each, and has a People tab. The app follows the phone's light or dark setting.

- **App code.** The first screen asks for the app code. It is a password field with a **Show** button, so a password manager can fill and save it. The app code and the admin code save as two entries, named `app` and `admin`. The phone keeps the sign-in until someone taps **Sign out** in the cog menu.
- **Your name.** After the code, tap the **Name** box to open the list of names, and tap yours, or type a new one and tap **Add**. The list closes when you pick, tap outside it or press Escape. It filters as you type, ignoring capitals and extra spaces, and **Add** only shows when no name matches exactly. **Use another code** goes back to the code screen. The same name in two groups is the same person. Change it from the cog at the top right. That renames you in every group you're in, unless a group already has someone with that name.
- **Copy invite.** Settings has a button that copies "Join Share expenses", the app's address and the app code, to paste into a chat. Anyone signed in with a name can use it. The admin code is never in it.
- **Admin.** The admin code works like the app code and also lists every group. The admin can do what an organiser can in any group, and sees Groups and People tabs at the bottom. To add expenses or mark payments, the admin adds their own name to the group first. Admin isn't a role on a name, so there's no way to make someone else an admin in the app.
- **People.** The admin's second tab lists everyone, with a search box. Each row shows "Organiser of 3 · Member of 5". Tap a name to switch them on or off as organiser of each group they're in, or to delete them. A group always keeps one organiser. Someone in a group is hidden: they can't sign in or be added, but their expenses, payments and balances stay exactly as they were, and they can be restored from the Deleted list. Someone in no group is erased for good, and the name can be used again. If anything still refers to them, they're hidden instead. The only organiser of a group can't be deleted until someone else is organiser.
- **Theme.** The cog also sets System, Light or Dark. It is remembered on the phone.
- **Text size.** Text follows the phone's text size. It starts from the sizes in the pickleball planner. Chrome on Android needs the `text-scale` tag in `index.html`, and an iPhone uses its own body font.
- **Groups.** Creating a group takes a name, an icon and a main currency. The icon is any emoji, typed or picked from the phone's emoji keyboard. You become the group's organiser.
- **Currencies.** Pick the other currencies members can use. An organiser can change them later, except one that an expense already uses.
- **No joining.** Organisers add members by name, from the box at the top of the group details. If you've been added, you're in the group once you pick your name. An old group link opens the group for its members. For anyone else it says they're not in the group, and nothing is added. The group codes aren't used any more.
- **Code tries.** After 5 wrong app or admin codes, each further try has to wait longer. A right code clears the count.
- **Group name and icon.** Organisers can rename the group and change its icon from the row at the top of the group details.
- **Members.** Organisers can add (the box is at the top), rename and remove members, and make others organisers. Anyone can rename themselves. A group always keeps one organiser. Someone with expenses or payments can't be removed.
- **Your groups.** The home page lists the groups you made or were added to, on any phone you sign in on. **Leave group** takes you out of the group, unless you're its last organiser or have expenses in it.
- **Adding an expense.** Tap **+** and type the amount on the calculator. Saving opens Balances. Editing an expense goes back to the Timeline. It does `+`, `−`, `×` and `÷`, and shows the total as you go. The arrow key moves to the next step. Then add a title, category and who paid. The date is the day it is added.
- **Splitting.** The split is even by default. Untick people to leave them out, or tap an amount to type an exact share. The shares must add up to the total. Odd cents go to the first people in the list.
- **Reset.** Once the split has been changed, Reset puts everyone back in with an equal share.
- **Changing an expense.** Whoever added it, or an organiser, can edit or delete it from the Timeline. Everyone else can see it.
- **Converting.** For a currency that isn't the group's, choose to convert it. Converting suggests today's rate. Tap **Counts as** to type what your card charged, or **Use rate** to go back to the suggestion.
- **Balances.** The Balances tab shows what you are owed or owe in each currency, and a short list of payments that clear everyone. Converted expenses count in the group's currency. Summary, Your payments and Others can each be collapsed.
- **Convert all.** When the group is ready to settle, an organiser can tap **Convert all to AUD** on Balances (AUD being the main currency; any group currency works). It moves every balance in another currency into that one at today's rate. Each rate shows first, and **Edit** changes it. Only what was entered so far is converted. Anything added later keeps its own currency, so balances can be mixed again and converted again.
- **Undoing a conversion.** **Undo** is on the newest conversion in Activities. It is blocked while a payment in that currency was marked paid since, so undo that payment first. Expenses and payments from before a conversion can't be edited, deleted or undone until it is undone.
- **Settling up.** Pay outside the app, then tap **Paid**. The people in a payment, or an organiser, can mark it paid, and tap **Undo** to bring it back. Paid payments stay in Activities and count towards the balances.
- **Timeline.** Expenses and payments by day. Each day is a section that starts open, and one button closes or opens them all. A **Paid by** menu shows only what one person paid and hides the payments. It resets to Everyone when you leave the group.
- **Done marks.** Tap **I'm done adding** when you've added all your expenses, and **Undo** to take it back. The group page shows who it is still waiting on. Organisers also see **Mark all as done adding** on Balances while anyone is still not done.
- **Status.** Each group is Active, Ready to settle, Settled or Archived. It is Active until it has an expense and everyone is done, then Ready to settle, then Settled once nothing is left to pay. Adding, editing or deleting an expense clears the done mark of the person who did it, so the group goes back to Active until they are done again. Everyone else's mark stays.
- **Archiving.** An organiser can archive a group and unarchive it later from the group details. An archived group is read-only.
- **Deleting groups.** An organiser can delete an archived group. It disappears for everyone, but nothing is erased: an admin sees it under the Deleted filter on Home and can restore it, and the server records who deleted it. Nothing removes deleted groups automatically yet.
- **Order and filters.** The home page lists every group with its status, newest activity first. Activity is adding, changing or deleting an expense, marking or undoing a payment, converting or undoing a conversion, and making the group. Groups with no activity come last, by name. Search and the status filter keep that order. Tap a status to show only those groups. Archived groups, and deleted ones for an admin, sit in a closed section at the bottom. A search that matches one opens it, and so does a page with nothing else on it. **New group** is the black button at the top.

## Exchange rates

Rates come from [Frankfurter](https://frankfurter.dev) v2, which blends rates from many central banks. It needs no key and updates once a day, so a rate can be a day old. It covers every currency in the app, including VND, AED and FJD. If a lookup fails, type the converted amount by hand, or the rate when converting all. A rate is saved with each expense and conversion, so later changes don't touch it.

## How to run

You need Node 22.13 or later.

```bash
cd apps/share-expenses
npm install
cp .dev.vars.example .dev.vars
npm start
# open http://localhost:8787
```

This uses a database on your computer, not the ones on Cloudflare. The `.dev.vars` file holds the two [codes](#codes).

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

### Speed

The phone keeps the last group and home list in memory, so switching between Balances, Timeline and group details opens at once. Anything older than 3 seconds is checked in the background, and the screen redraws only if something changed. Signing out or changing who you are clears it.

**Convert all** reads the group fresh before it shows its rates, and again before it converts. If the balances moved, it closes the sheet and asks you to try again. The server checks **Paid** against the current payments.

Opening a group takes 1 trip to the database, entering the app code takes 2 and picking a name takes 4, and the home page takes 2, however many groups there are. Each group's status is kept on the group and updated when it changes, so the home page reads one row per group, not every expense. Any change to a group checks the sign-in and whether the group is archived in one trip, so saving, editing or deleting an expense takes 4, marking done takes 3, and adding a member takes 4. Exchange rates are kept for 5 minutes. A starting server checks the tables in 1 trip.

`wrangler.jsonc` places the server in Sydney (`aws:ap-southeast-2`), next to both databases, which are in Oceania. The real app and test links each have their own `placement` setting, so a database in another region needs its own value. Smart Placement isn't used, because it needs steady traffic from several places before it moves anything. The database's location is set when it is created.

### Changing the database

Tables change through the entries in `src/schema.js`, which run once per database on its first request. Before a new entry reaches the real database:

1. Back up the database. This needs your Cloudflare login (`npx wrangler login`).

   ```bash
   npx wrangler d1 export share-expenses --remote --output share-expenses-backup.sql
   npx wrangler d1 time-travel info share-expenses
   ```

   The second command shows a restore point. Time Travel keeps 7 days on the free plan, and 30 on the paid plan.
2. Try the change on a copy. Import the backup into a throwaway database and point a test at it, or run `npm test`, which builds a database from the older tables, fills it with sample data, applies the change and checks that every row is still there.
3. Compare before and after. Row counts for each table, and the balances of a few groups, should match.
4. Deploy. If something is wrong, restore from the Time Travel restore point.

Keep the backup file out of the repository. It holds real names and costs.

### Sample data

A test link can load sample groups, so someone can click around without making their own. On a phone with no groups, the home page has **Try with sample groups**. Settings has **Start again**, which replaces your sample groups with a fresh copy.

- Each visitor gets their own copy, so changes don't show to anyone else.
- The groups cover every status, several currencies kept and converted, uneven splits, people left out, every category, payments made and payments still owing, and someone still adding expenses.
- Everything is dated before today, counted back from when the copy is made.
- Copies older than a week are removed the next time someone loads one.
- The live app can't load sample data. The server only allows it when `APP_ENV` is `test`, which is the value test links get from `wrangler.jsonc`.

To try it locally, run `npx wrangler dev --var APP_ENV:test`.

### Codes

The app code and admin code are hosting secrets, never in the repository. They must differ and have at least 4 characters. The app refuses to sign anyone in until both are set. Test links use the sample codes `dink` and `smash` from `wrangler.jsonc`, so don't put real data there.

To set them for the real app, open the Worker's **Settings > Variables and Secrets** in [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) and add `APP_CODE` and `ADMIN_CODE` as secrets. To run locally, put them in `.dev.vars`, which is gitignored:

```
APP_CODE=dink-paddle
ADMIN_CODE=smash-kitchen
```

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

### First deploy

1. Set both [codes](#codes) before you merge. Until they exist, nobody can sign in.
2. Merge to `main`.
3. Open the Worker's [Deployments](https://dash.cloudflare.com/?to=/:account/workers/services/view/share-expenses/production/deployments) and check that the newest one shows the merge commit.

Cloudflare only builds when a commit changes a file under the build watch path `apps/share-expenses/*`. A merge that touches nothing in this folder starts no build. If the deployment is missing, change a file in the folder and merge that.

Database IDs aren't secret, so they are kept in `wrangler.jsonc`. Test links share the test database, so only put made-up names and costs in them.
