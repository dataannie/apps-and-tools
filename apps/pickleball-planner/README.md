# Pickleball Planner

> A phone app for pickleball groups to vote on times, see who is playing, split court costs and run the rounds on the day.

| | |
|---|---|
| **Status** | ✅ working |
| **Tags** | `web`, `sports` |
| **Stack** | HTML, JS modules, Cloudflare Workers, D1 |
| **Added** | 2026-12-24 |

## What it does

People join with a code, vote on times and RSVP. Organisers look after the sessions, venues and costs:

- **Codes.** The player code opens the player view and the organiser code opens the organiser view. The organiser code lists organisers only. After 5 wrong codes, each further try has to wait longer. A day without a try resets the count.
- **Password managers.** The code shows as dots until you tap **Show**, and a password manager can fill and save it. Each type of code and each group saves as its own entry, such as `pickleball-planner-organiser (Tuesday crew)`. Entries saved on a test link start with `pickleball-planner-test`. Renaming a group starts a new entry the next time a code is saved.
- **Groups.** Each group has its own codes, players, venues, sessions, costs and stats. The code someone enters decides which group they see. See [Groups](#groups).
- **Names.** Pick a name from the list. With the player code, you can add a name that isn't listed. If there are no organisers yet, the organiser code creates the first one.
- **Menu.** Tap your name to switch player, use another code, or switch between the organiser and player views.
- **Side menu.** On a wide screen, such as a phone turned sideways, the tabs are icons down the left side. Tap the button at the top to show their names, and again to hide them. The app remembers which you chose on that device.
- **Text size.** Text grows with the size set on the phone. On Android, it starts growing from the second step above the default, and this needs Chrome 146 or later.
- **Group tab.** Organisers can add, rename and remove players, choose who else is an organiser, and copy an invite with the app link and player code. There is always at least one organiser.
- **Changing a code.** Tap a code in the Group tab to show or hide it, or hold it to copy it. Tap **New code** next to it and the app makes a new one. Everyone who used the old one has to enter the new one, except the organiser who changed it.
- **Removing an organiser.** Removing another organiser, or unticking **Organiser** for them, makes a new organiser code. Share it with the other organisers. They also know the player code, so change that too if they are leaving the group.
- **Stats tab.** Players can see their own results from hosted sessions. Organisers can also view another player's results, rankings, games and rests, and who has played with whom. See [Stats](#stats).
- **Venues tab.** Organisers can save venues with an address, price per court hour and cancellation notice. The notice can be left blank if it isn't known. The address opens in Google Maps. Search by the start of any word in a venue's name or address. With a [Google key](#google-maps-suggestions), typing a name suggests places and fills in the address.
- **Booking a venue.** A venue can also have a booking website or email, racquet hire and notes. The list shows **Book online** or **Email to book** if there is one. Tap **Edit** to see the racquet hire and notes. If a venue has more than one court price, add the usual one as the price and the rest in the notes.
- **Sessions.** Organisers can create a session and edit it later. Whoever creates it is In, and can tap **Out** if they aren't playing. Everyone else can see it. Dates come from a month calendar and times from a clock face, all in Brisbane time.
- **Past sessions.** Organisers can add a session that has already been played, up to 6 months back. Add who played, finalise the cost, and host it to add rounds and scores for Stats.
- **Suggestions.** The session form fills in 6 players per court, the venue's usual price and an RSVP-by date based on its cancellation notice. Anything you change by hand is kept, and the RSVP-by date is optional.
- **Votes.** Organisers can offer 2 to 6 times, each at its own venue or with the venue not decided, and players answer Yes or No to each one. Changing a time clears its votes, but changing only the venue keeps them.
- **Locking in.** When an organiser locks in a time, the Yes voters become players in the order they voted, up to the player limit. The rest are pending. The player limit is optional, and without one everyone who joins is In.
- **RSVPs.** Players answer In or Out, and can tap their answer again to clear it. When a session is full, or others are already pending, In means pending. An organiser approves pending players when there is a spot. Changing the player limit never moves or removes anyone.
- **Other players.** Any player can add another player or someone new. Organisers can pick several people and add them all at once. Organisers can also remove players and see the latest changes to each session.
- **Late dropouts.** Someone who drops out after the RSVP-by date owes a share, unless another player takes the spot. The app asks them to confirm first. If a session has no RSVP-by date, nobody is late. Only organisers see the list of late dropouts, and they can waive the charge. If they cut a court, the app asks which late dropouts to let off.
- **Costs.** The cost is optional, and can be per court hour or per player. A cost per court hour is split between the players, rounded up to the next 5 cents. Until RSVPs close, a session shows the price now and, with a player limit, the price if full. A cost per player is the same however many play. After the RSVP-by date, or the session itself if there isn't one, an organiser finalises the cost and ticks off who has paid. The app doesn't take payments.
- **Cancelling.** Organisers can cancel a session with a reason, and restore it later. Nobody owes anything, unless it's too late to cancel with the venue and the organiser chooses to split the cost. A cancelled vote is removed.
- **Deleting.** Organisers can delete a session for good, with its players and payments. The button is at the bottom of the session.
- **List and calendar.** The Sessions tab shows a list or a month. The month circles the dates you're signed up for. Past sessions can be filtered, and start on the ones you attended. The phone's back button closes whatever is on top, one step at a time.
- **Links.** Each page has its own link, including the courts, the host's tabs and full screen. Copy it from the browser's address bar, or use **Copy link** on a session. Someone new enters the code and picks a name first, then lands on that page. Venues, Group and the group's stats only open for organisers.
- **Group chat messages.** The app writes the messages for a vote, a session, an open spot, a payment, the cost per person, a change or a cancellation. Organisers can edit one before copying it into the group chat. The cost message ends with "please PayID to", so add your number after it.
- **Copy player list.** Organisers can copy the names of everyone who is in, one per line, to paste into another app. Pending players are left out.
- **Add to calendar.** The session downloads as a calendar file, which works with any calendar app. iPhones offer to add it straight away, and on other devices you open the file. An entry doesn't update itself, so add the session again if it changes.
- **Home screen.** On Android, open the browser's menu and tap **Add to home screen** or **Install app**. On an iPhone, tap **Share**, then **Add to Home Screen**. The iPhone app may ask for the code again.
- **Old sessions.** A session and its rounds are deleted 6 months after it is played, including in an archived group.

### Groups

The super admin code opens the **Groups admin** page, which lists every group with its codes and number of players. It's only for adding and changing groups, and only the super admin sees it.

- **Adding a group.** Tap **New group** and give it a name. The app makes a player code and an organiser code. Tap **Copy organiser invite** and send it to whoever will run the group. The first person to use the organiser code becomes its first organiser.
- **Codes.** A player code is two pickleball words and an everyday word, such as `dink-paddle-maple`. An organiser code has three pickleball words, such as `lob-kitchen-volley-tiger`. Capitals don't matter, and a space works the same as a hyphen. Tap a code to show it, or hold it to copy it.
- **Finding a group.** Tap a group's name to open or close its details. The search box at the top finds a group by any word in its name.
- **Archiving a group.** Tap **Archive group** in a group's details. Its codes stop working and its players can't open it. It moves to **Archived groups** at the bottom of the page. Tap **Restore** to bring it back as it was, with the same codes. Players on phones that were signed in don't need to enter the code again.
- **Deleting a group.** Only an archived group can be deleted. Tap **Delete** in **Archived groups** and type the group's name. This deletes its players, sessions, venues, costs, stats and codes, and can't be undone.
- **Running or playing in a group.** The super admin can't open a group. Tap your name and then **Use another code**, enter that group's code and pick your name. The organiser code only lists organisers, so an organiser has to add you as one first, unless the group has none yet.
- **What the super admin sees.** Each group's name, codes, and how many players and organisers it has. Its sessions, player names and payments don't show.
- **Links.** A link only opens for people in its group.

### Host mode

An organiser runs the rounds from their phone, and everyone else sees their court on their own.

- **Starting.** Open a session and tap **Host this session** to start with its courts and the players who are In. Or tap **Host ad hoc session** on the Sessions tab to start with an empty list. An ad hoc session has no RSVPs or costs.
- **Past sessions.** A past session can be hosted too. Rounds are drawn at random, so swap players to match who played.
- **Players.** Add players from the group, type or paste new names, or add numbered players. New names join the group. Numbered players such as P3 don't, unless you rename them. Untick someone who is late or taking a break. **Remove all** clears the list, except for players on a court.
- **Courts.** Tap **Add court** for each court you have. Courts in use are green. Each court is doubles or singles, and can have its own number or name. Untick a court to leave it out, or tap **Remove all** to start again.
- **Drawing a round.** The players with the fewest games go first, then anyone who has waited long enough, then at random. Courts are arranged to keep repeat partners and opponents low. Someone who arrives late or comes back from a break starts level with the group.
- **Even matching.** **Even teams** gives each court two sides of about the same strength, so the strongest and weakest players are often partners. **Similar skill** puts people of about the same strength together. Neither changes how many games someone gets.
- **Levels.** Match by **Levels** to give players a level from 1 to 3, with 3 the highest. Tap **Level** next to a name to step through them.
- **Ranking.** Match by **Ranking** to put players in order, strongest at the top. Drag a player by the dots, or type their place in the box next to their name. **Rank all** adds everyone who isn't ranked to the end, highest level first. Clear a place to take someone's rank away. The list can be sorted by name or by rank, and dragging works when it's by rank.
- **Next time.** Only organisers see levels and ranks. Players in the group keep theirs for next time, and numbered players don't.
- **Running a round.** Swap players, switch partners on one court or shuffle all the courts. A court with a score is locked until the score is cleared. The next round is drawn when the host taps **New round**. A host who is also playing sees their own court under the round controls.
- **Scores.** Tap the winners, then the other side's score. Games go to 11, 15, 21 or another score, and are won by 1 or 2. The winners' score can be up to 99, with any lower score for the other side. A court can have up to 5 games in a round, with different partners.
- **Timer.** The countdown starts at 12 minutes. Tap the minutes and scroll to change it, from 1 to 99. It rings a bell for 2 seconds at zero, on the hosting phone and on any device in full screen. The app has to be open on the screen for it to ring. A new round resets it, and going back to the round before brings its time back.
- **Full screen.** The courts fill a phone, tablet or TV. The host's controls stay on the screen. Players only see an **Exit** button.
- **On the courts today.** Today's hosted sessions are at the top of the Sessions tab until the host ends them. If you're playing, the card shows your court for the current round, or that you're resting.
- **What players see.** Their own court, partner and opponents, then every round. If the host goes back to an earlier round, players see that one as the current round. Players can add and change scores for their own games, and everything else is view only. The page updates within about 10 seconds.
- **Scores from players.** A player taps **I won**, **I lost** or **Tie**, then the score, such as 11-7. **Different score** changes the winners' points, or both teams' points for a tie. Anyone who played the game can change or clear its score later, including one the host entered. If two people score a game at the same time, the first one saved stays. A score the host enters without reception replaces a player's.
- **Ending a session.** Tap **End session** at the bottom of the Rounds tab. The session leaves the top of the Sessions tab, and its page says it has ended. Everyone can still see the rounds and add scores. Tap **Resume session** to carry on.
- **Cloning a session.** Tap **Clone session** at the bottom of the Rounds tab to start a new ad hoc session with the same players, courts and settings. Everyone starts ticked, and rounds and scores aren't copied. The original session doesn't change.
- **Without reception.** The hosting phone keeps its own copy, so the host can carry on and even reopen the app. Changes are sent once reception is back. If the phone has since used another code, they are sent when it's back in the first group.
- **Changing hosts.** One phone hosts at a time. Another organiser can open the session and tap **Host from this phone**.

### Stats

Everyone has **My stats**, which covers the hosted sessions they played in over the last 6 months. Open it from the **Stats** tab, or tap **My stats** under **See courts** on a session.

Tap a section's heading to open or close it. The phone remembers which ones you leave open.

- **Totals.** Games played, games won and lost, win rate, and points won minus points lost. Results only count games with a score, and a tie is half a win.
- **Sessions and games.** All sessions shows the result of each one. Pick one to see every game in the order you played, with your partner, opponents and score.
- **Partners and opponents.** Your games and results with each partner and against each opponent. Games without a score only add to the number of games. Tap a heading to sort by it.

Organisers can view **My stats** as another player. Pick a name from the first drop-down, which lists everyone who has played in a hosted session. Opening the **Stats** tab again goes back to your own.

Organisers can switch to **Everyone** for the whole group. If a session is picked, it stays picked. The server doesn't send that to anyone else.

- **Sessions.** Starts on all hosted sessions, which covers the last 6 months. Pick one to see it on its own.
- **Games.** Pick a session to see every game in the order they were played, with who won and the score. Games without a score are listed too.
- **Rankings.** Go by adjusted points, wins or points won minus points lost. Adjusted points estimate how many points a game each player adds, whoever they were drawn with.
- **Games and rests.** Each player's games, rests, and how many different partners and opponents they've had. Tap a heading to sort by it.
- **Pairings.** Pick a player to see how many rounds they've partnered and played against everyone else.
- **Names.** A name that isn't linked to the group, such as one from an older session, counts as the player with the same name. Numbered players such as P3 only show when you pick their session.

The phone remembers the name until the code changes or browser data is cleared.

[`docs/spec.md`](docs/spec.md) describes the full app. [`docs/prototype.html`](docs/prototype.html) shows the layout and flow. Download it and open it in a browser to click through it.

## Live app

https://pickleball-planner.dataannie.workers.dev

## How to run

You need Node 22.13 or later.

```bash
cd apps/pickleball-planner
npm install
cp .dev.vars.example .dev.vars
npm start
# open http://localhost:8787
```

This uses a database on your computer, not the ones on Cloudflare. The sample codes are in `.dev.vars`.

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

Test links are off. `preview_urls` is `false` in [`wrangler.jsonc`](wrangler.jsonc), and each deploy applies it. The **Preview** switch in Cloudflare's **Domains** tab controls the same setting, so leave it off too. To try a change before merging it, [run the app on your computer](#how-to-run).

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

Cloudflare fills in the repository's name, so change it to `pickleball-planner`. It must match the name in `wrangler.jsonc`.

5. In the app's **Settings**, find **Variables and Secrets** and add the three codes below. Choose the type **Secret** for each one, then deploy.

## Configuration

| Secret | What it is |
|---|---|
| `MEMBER_CODE` | The first group's first player code |
| `ORGANISER_CODE` | The first group's first organiser code |
| `ADMIN_CODE` | The super admin code, which opens the Groups admin page |
| `GOOGLE_PLACES_KEY` | Optional. A Google key for venue suggestions |

The player and organiser codes need at least 4 characters each, and the two must differ. The super admin code needs at least 12. Make it long and hard to guess, because it shows every group's codes. Capitals don't matter. Don't reuse a password.

The app copies the player and organiser codes to its database the first time someone enters one. After that, change them in the Group tab. Changing those two secrets does nothing.

The super admin's name is `ADMIN_NAME` in [`wrangler.jsonc`](wrangler.jsonc). It isn't a secret.

The super admin code is never copied to the database or shown in the app. To change it, change the secret and deploy. Everyone who used the old one is signed out. Without this secret, the Groups admin page can't be opened and the groups work as usual.

Test links use the sample codes `dink`, `smash` and `grand-slam-champion`, so only put made-up names and sessions in them. Database IDs aren't secret, so they are kept in `wrangler.jsonc`.

### Google Maps suggestions

Without a key, venues are typed by hand and everything else works the same. To turn suggestions on:

1. [Create a Google Cloud project](https://console.cloud.google.com/projectcreate) and [turn on billing](https://console.cloud.google.com/billing/linkedaccount). Google asks for a card.
2. Enable [Places API (New)](https://console.cloud.google.com/apis/library/places.googleapis.com) for the project.
3. In [Credentials](https://console.cloud.google.com/apis/credentials), create an API key. Under **API restrictions**, restrict it to **Places API (New)**.
4. In the Cloudflare app's **Settings**, add the key as a **Secret** named `GOOGLE_PLACES_KEY`, then deploy.
5. Set up a [budget alert](https://console.cloud.google.com/billing/budgets) if you want an email when Google charges anything.

The app sends Google up to 300 requests a day, which stays under the 10,000 free requests a month. After that, venues are typed by hand until the next day. Only organisers can search, and the key never reaches a phone. Test links have no key, so they show no suggestions.

## Notes

- **Database tables.** The server creates and updates the tables itself, on the first request after a deploy. To change them, add an entry to `MIGRATIONS` in [`src/schema.js`](src/schema.js). Don't edit an entry that has been deployed. Don't drop and rebuild a table that others link to either, because the linked rows are deleted with it.
- **Database checks.** The database refuses rows that mix two groups, and sessions without a venue, time, hours or courts unless they are votes. If you add a table that links to these, add a check for it too.
- **Database trips.** Each trip to the database can be slow, so opening a tab takes two: one to check who is asking, and one for everything on the screen. Reads in the same `Promise.all` share a trip through [`src/together.js`](src/together.js). A test counts the trips.
- **Staying up to date.** While the Sessions tab is open, the page asks every 30 seconds whether anything has changed, and loads again only if it has. The database counts the changes to each group in `play_groups`, using the triggers at the top of [`src/schema.js`](src/schema.js). If you add a table or column that a page shows, make sure its changes are counted too, or other phones won't get them until something else changes.
- **Past sessions.** The page keeps sessions from before today and loads them again only when one changes or a new day starts. [`src/kept.js`](src/kept.js) decides what to send, and [`public/api.js`](public/api.js) puts the two parts back together. An open hosted session has its own check every 10 seconds.
- **App files on the phone.** [`public/sw.js`](public/sw.js) keeps a copy of the app's files so it opens without reception. Add any new file in `public/` to its list. A test checks this.
- **Fonts.** Bebas Neue and Inter are in `public/fonts/` with their licences, so phones don't contact Google to load them.
