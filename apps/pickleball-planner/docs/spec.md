# Pickleball session planner: app spec

24 December 2026

A small web app for groups of any size to vote on times, see who is playing, manage extra players and split court costs. Players open a shared link, enter their group's code and pick their name before they see any sessions. Nobody needs an account.

## Scope

The app can hold several groups. Each one has one or more organisers and its own codes, players, venues, sessions, costs and stats, and can't see anything of another group's. A super admin adds and manages the groups, but can't open them. A group has no minimum or maximum size, and players can be added or removed at any time.

**In version 1**

- Several groups, each with its own player and organiser codes
- Voting on proposed times
- RSVPs, adding other players and a pending list
- Saved venues with name, address, usual price, cancellation notice, booking website or email, racquet hire and notes
- Cost per person and paid ticks
- Copy-to-group-chat messages and an add to calendar button
- Host mode: drawing rounds, scores, a timer and a live view for players
- Stats from hosted sessions: each player's own, and the group's for organisers

**Not in version 1**

- An automatic waitlist
- Taking payments, or balances carried between sessions
- Phone notifications
- Booking courts through a venue's system

## Groups

- The super admin code opens the Groups admin page, which is all it does. It isn't any group's organiser code, and only the person who runs the app has it.
- The app makes every code, so two groups can't end up with the same one. A player code is two pickleball words and an everyday word, such as dink-paddle-maple. An organiser code has three pickleball words and an everyday word, such as lob-kitchen-volley-tiger.
- Codes ignore capitals, and a space counts as a hyphen. A group keeps the codes it has until an organiser makes a new one.
- A new group starts empty. The first person to use its organiser code becomes the first organiser.
- The super admin can't open a group, or use the organiser or player view. To run or play in a group, they use its code and pick their name like anyone else.
- The super admin's name is set with the app's hosting settings. Sessions they created or hosted when they could open groups still show it.
- Someone who plays in two groups uses a code for each, one at a time.
- If a second tab has switched to another group, a change made in the first tab isn't saved. The page updates and asks the person to try again.
- The super admin can rename, archive, restore and delete groups.
- An archived group's codes and sign-ins don't work, and entering one of its codes says the group is archived. Nobody can open it. Restoring it brings back its codes, its sign-ins and everything in it.
- Sessions in an archived group are still deleted 6 months after they are played.
- Only an archived group can be deleted, and the super admin has to type its name. Its players, sessions, venues, costs, stats, codes and sign-ins are deleted for good.

## How a session runs

1. **Propose.** An organiser offers one or more times, or skips voting when the time is already settled.
2. **Vote.** Players answer Yes or No for each time.
3. **Lock in.** The organiser picks a time and sets the venue, courts, length and RSVP-by date, and can set a player limit and cost. Yes voters become In, in the order they voted, up to the limit if there is one.
4. **RSVP.** Everyone else answers In or Out. Tapping the chosen answer again clears it and frees the spot. Anyone over the limit goes to Pending.
5. **Adjust.** The organiser adds a court, extends the hours, raises the limit, approves pending players or cancels a court.
6. **Play.** An organiser can host the session, which draws the rounds and shows everyone their court.
7. **Settle.** The organiser finalises the cost, shares the amount each person owes and ticks off who has paid.

## Rules

### Setting up a session

- Dates are picked from a month calendar with a Today button. A new session starts on today at the next full hour. Tapping a date picks it and closes the calendar. A small Today link highlights today without picking it. Times are picked on a clock face: tap the hour or minute to change it, tap a label, or drag for any single minute. A keyboard button allows typing.
- A session can start on any date in the last 6 months, for one that has already been played. A new past session has no RSVP-by date. Votes only offer future times.
- The first screen asks for the start, the venue and whether the group votes on times (off by default). Each time in a vote has its own venue, which can be left as "Venue not decided". A new time starts with the venue of the time above it, and the same time can be offered at two venues. The venue of the time locked in carries through to the session.
- The venue list includes "Add new venue". Typing a name shows Google Maps suggestions that fill in the name and address, and an address can also be typed by hand. Saving it selects the venue and keeps everything already filled in.
- Tapping a number opens the phone's number pad with the old value selected. This covers courts, hours, player limit and price.
- Dates and times read "Mon 28 Dec, 6:30pm-8:30pm". Minutes and am or pm always show.
- The organiser who creates a session is In by default and can change to Out. A session locked in from a vote uses the votes instead.
- The cost is optional. It can be a price per court hour or per player. The price per court hour fills in from the venue and can be changed for one session. Later changes to the venue's price or notice do not affect sessions already created.

### Editing a session

- The organiser can edit the time and venue at any time until the cost is finalised. Everyone stays In.
- The RSVP-by date and price update unless they were set by hand.
- During a vote, the organiser can change venues and add, change or remove times. Changing a time clears its votes. Changing only its venue keeps them.
- A change to the time or venue brings up a ready-made group chat message, unless the session is over.

### Cancelling a session

- The organiser can cancel a session or a vote, after confirming, and gets a message for the group chat.
- A reason is optional, with quick picks (Not enough players, Weather, Court unavailable) or free text. It shows in the message and on the session page.
- A cancelled session is kept, labelled Cancelled, and can be restored. It stays under Upcoming until its date passes, then moves to Past. A cancelled vote is removed.
- An organiser can also delete a session entirely, after confirming. Its players, payments and changes go too, and it can't be restored.
- Under Past, cancelled sessions are hidden by default, except from anyone who still owes for one.
- Nobody owes anything by default. If it is too late to cancel with the venue, the organiser can still split the cost between the players who were in.

### RSVP-by date

RSVPs close at the end of the day before the last full weekday to call the venue. The date is worked out from the venue's cancellation notice, and the organiser can change it.

- The cancellation notice is optional, since some venues' is unknown. Without one, there is no calling day and no suggested RSVP-by date.
- Venue deadline = session start minus the notice in hours.
- The calling day is the last weekday before the deadline. The deadline day itself counts only if the deadline is 5 pm or later.
- Public holidays are not considered, so the organiser adjusts the date by hand around them.
- If the calculated date has already passed, it is left blank for the organiser to pick.
- The date is optional. Without one, nobody is late, and the organiser can finalise the cost once the session is over.
- Organisers see the calling day and venue deadline on the session page.

| Session | Notice | Last day to call | RSVP by |
| --- | --- | --- | --- |
| Sat 9 am | 2 hours | Fri | Thu |
| Sat 9 am | 36 hours | Thu | Wed |
| Sun 9 am | 2 hours | Fri | Thu |
| Mon 9 am | 2 hours | Fri | Thu |
| Tue 6 pm | 2 hours | Mon | Sun |

### Player limit and pending

- Each session has its own player limit, which the organiser can set to any number, change at any time or leave blank. Without one, everyone who joins is In. The app suggests 6 per court and updates that as courts change. A limit typed by hand, such as 8 players on 1 court, is kept.
- Session length starts at 2 hours, which is also the minimum.
- Raising the limit moves nobody automatically. The app suggests pending players in the order they joined, and the organiser approves them.
- When a confirmed player drops out, the app suggests the first pending player. The organiser can approve them or choose someone else.
- Lowering the limit removes nobody. The app shows how many players the session is over by.
- Any player can add another player in the group or someone new from a searchable drop-down. Someone new joins the group too. Organisers can pick several people at once, and they sign up in the order they were picked. An added player pays their own share, and the organiser's recent changes show who added them.
- Everyone in a session has a name, so guests can't be added. Older sessions can still have guests. Each one takes a spot, leaves with their host, and can be removed by their host or an organiser.

### Who owes after dropping out

The end of the RSVP-by date is the cutoff.

| Situation | Owes a share? |
| --- | --- |
| Drops out by the RSVP-by date | No |
| Drops out later and the spot stays empty | Yes |
| Drops out later and the spot is filled | No, the replacement pays |
| Drops out later and the organiser cancels a court | No, once the organiser confirms who is released |
| Organiser waives the charge | No |
| Still pending when the session starts | No |

Clearing In after the RSVP-by date counts as dropping out, with the same warning. A late dropout can't clear Out.

### Splitting the cost

- With a price per court hour, share = total court cost ÷ number of people who owe, rounded up to the next 5 cents.
- With a price per player, everyone who owes pays that price, however many play. It isn't rounded.
- Without a cost, the session shows no price, charges or payments, and nobody is late if they drop out.
- A host pays for any guests in an older session.
- Example: 2 courts × 2 hours × $25 an hour = $100. Split between 12 players, that is $8.35 each.
- Waiving a share of the court cost spreads it across everyone else. The organiser sees the new amount straight away and can undo it.
- Until RSVPs close, the app shows the price with every spot taken, labelled "each if full", and the price with the players signed up so far, labelled "each now". Without a player limit, it only shows "each now". After that it shows the real split as an estimate until the organiser finalises it.

### Hosting

- An organiser hosts a planner session or an ad hoc one. A planner session fills in its number of courts and the players who are In. Changes made while hosting don't affect RSVPs or costs.
- A past session can be hosted to add its rounds and scores. They count in Stats under the session's date, and move with it if the date is changed.
- An ad hoc session starts empty, belongs to the day it was started, and has no RSVPs or costs. Everyone in the group can see it.
- The host can end a session, which takes it off the top of the Sessions tab. An ad hoc one moves to Past ad hoc sessions. Its rounds stay for everyone to see, scores can still be added or changed, and it counts in Stats. The host can resume it.
- The host can clone a session, before or after it ends. The clone is a new ad hoc session for that day, with the same players, courts, scoring and matching settings, and no rounds. Every player and court is ticked. Players in the group have their current name, level and rank, and someone who has left the group is listed by name only.
- A name that is typed in or pasted joins the group, and a name already in the group is that player. Numbered players don't join until they are renamed. Names added without reception join once the phone is back online.
- One phone hosts at a time. Another organiser can take over, and the first phone goes back to viewing.
- Hosting carries on without reception. The hosting phone keeps every change and sends them when it can. If someone else took over in the meantime, those changes are lost.

### Drawing a round

- Courts are filled to seat the most players. Doubles is preferred when doubles and singles seat the same number.
- The players with the fewest games play first. Between equals, anyone who has rested as many rounds in a row as they should plays, then it is random, so that groups mix.
- With twice as many players as spots or more, someone can rest two or more rounds in a row. With 8 players on 1 court, the most is 2.
- Someone who joins late or comes back from a break is credited with enough games to be level with the group. The credit isn't shown as games played.
- With singles and doubles courts in use, singles turns are shared around.
- Players are arranged to keep repeat partners and repeat opponents low. Repeat partners count for more.
- Every game counts towards who has partnered whom, so partners switched for a second game are remembered in the next draw.
- Removing a court during a round sends its players back to resting, with no game counted, unless the court has a score.
- Everyone sees the round the host has selected. A round drawn by mistake is kept: the host goes back to the round before, then taps "Go to round" when it's time to play the new one. It counts towards games and rests unless it's deleted.

| Even matching | What the draw does |
| --- | --- |
| Off | Ignores skill |
| Even teams | Gives each court two sides of about the same total strength |
| Similar skill | Puts players of about the same strength on a court |

- The host matches by levels or by ranking. Either one only affects who shares a court, never how many games someone gets.
- Levels go from 1 to 3, and a player without one counts as 2.
- Ranking puts players in order, strongest first. The players who are In are spread evenly from strongest to weakest, and one without a rank counts as average.
- A player's level and rank are remembered for their next session. A numbered player's aren't. Someone who isn't at a session keeps their place among those who are.

### Scores and timer

- A court can record up to 5 games in a round, each with its own partners. The winners start on the winning score, and any whole number up to 99 can be used, since timed rounds can end early. Ties are allowed.
- The winning score is 11, 15, 21 or a number the host picks. Games are won by 2 up to 15 and by 1 from 21, unless the host changes it.
- A court with a score can't be swapped or shuffled until the score is cleared.
- Players can add and change scores for games they were in, in any round they can see, even while the host has no reception. They pick whether they won or lost, then the score. Anyone who played the game can change or clear its score, including one the host entered.
- A change only counts if the score is still the one the player opened. Otherwise the newer score stays and the player is told. A score the host enters without reception replaces a player's.
- The timer counts down from 12 minutes by default, and can be started, paused, reset and changed. The length is picked from a scrolling list of 1 to 99 minutes. At zero it rings a bell for 2 seconds and vibrates if the phone can. A new round resets it and waits for Start.
- The bell needs the app open on the screen. The screen stays on while the timer runs and in full screen.

### Stats

- Everyone can see their own stats, and only organisers can see the group's. The server sends a player nothing from sessions or games they weren't in.
- Stats cover every hosted session that has a round, or one the person picks. My stats covers the sessions they had a round in.
- In organiser view, My stats has a player drop-down above the session one. It starts on the organiser, then lists everyone named who has had a round, from A-Z. The session stays picked when the player changes. Opening the Stats tab again goes back to the organiser's own stats.
- Each section opens and closes by its heading, and the phone remembers which are open. The first one starts open.
- One session lists its games in the order they were played, with or without a score. In the group's stats, the winners come first.
- Results only count games with a score. Games without one still count in the number of games, including with each partner and against each opponent. Win rate is wins divided by games, and a tie counts as half a win.
- A session has a My stats button under See courts for anyone who had a round in it.
- Adjusted points treat each score as the difference between the two sides' ratings, and find the ratings that fit every score best. Ratings are pulled towards 0, so a player needs several good games to rank high.
- Players who are level share a place. Anyone without a score is left out of the rankings.
- Games, rests and pairings count rounds, with or without a score.
- A member is the same person in every session, even after a name change. A name from an older session that isn't linked to the group is matched by name. Numbered players and guests are someone different each time, so they are only listed for their own session.

## Screens

The app is designed for phones first, with the main action on each screen reachable in one tap. Text is kept short: labels and messages say what something does or what to do next, and nothing else. Aim for one short sentence, and leave it out if the screen already makes it clear. Always warn about anything that can't be undone. Venue addresses open in Google Maps. The phone's back button closes the top layer (clock or calendar, then form, then session or tab) and leaves the app only from the Sessions list.

| Screen | Shows | Actions |
| --- | --- | --- |
| Join | One code box for the player, organiser or super admin code, shown as dots with a Show button inside the box and any error under it, then the group's name with a searchable drop-down of names in alphabetical order. The organiser code lists organisers only. No sessions or menu until a name is picked | Enter the code, then pick a name or add one from the search |
| Sessions | Upcoming sessions, soonest first, then open votes, then past sessions with the most recent first. A List / Calendar switch shows a month view instead, with the date circled in green when the viewer is signed up (In, Pending or voted Yes) and a gold dot under it when they are not. Past sessions use lighter shades and cancelled ones a grey dot. Today's hosted sessions come first, until the host ends them. One the viewer is playing in shows their court, or that they are resting, in the colours of their card on the courts page. Upcoming cards show players signed up and the player's own status. Past cards show Attended or Not attended, the number of players, and a label of Owing or Paid with the amount, guests included; organisers also see how many are unpaid. Attended means the person was In when it took place. A drop-down filters past sessions: All, Attended (default), Not attended, Not cancelled or Cancelled. Attended also shows any session the person still owes for, and Not cancelled any cancelled one. An organiser removes a no-show from the player list | Open a session; in the calendar, tap a day to see its sessions, or for organisers start a new one |
| Vote | A compact list with one row per time, with its venue and yes count. Tapping the venue opens Google Maps, and tapping the count shows who | Yes or No on each row; one "Lock in a time" button for the organiser, with the most popular time selected |
| Session | Time, duration, number of courts, venue, spots left, plain numbered lists of players and pending, cost per person. The hosted rounds, if there are any, and whether the host has ended the session | See courts, My stats, RSVP, add other players, add to calendar |
| Session (organiser extras) | Last day to call the venue, cost breakdown, late dropouts, paid ticks, recent changes | Edit (time, venue, courts, hours, limit, price, RSVP date), Message, cancel, restore or delete the session at the bottom of the page, remove a player with a two-tap ✕, approve pending when there is a spot, waive a charge, finalise the cost once RSVPs close |
| Courts (player) | Their own court, partner and opponents, or that they are resting. The round the host has selected and every earlier one below, newest first, with their row highlighted. It checks for changes every 10 seconds. Once the session has ended, it says so in place of their court | Add and change scores for their own games, Full screen. Everything else is view only |
| Host: Players | Each player from A-Z, or by rank while matching by ranking, with their level or rank if even matching is on | Add, rename, remove, In or out, even matching, levels, drag players into order or type a place, sort by name or rank, first names only |
| Host: Courts | Each court, and the scoring rules | Add, rename, remove, doubles or singles, in use or not |
| Host: Rounds | Round number, timer and controls at the top. The host's own court, if they are playing. The current round and the last one, then every round, which can be filtered by player. Once the session has ended, only the list of every round shows | End or resume the session, New round, Swap, Sit out, Shuffle all, Full screen, switch partners, score, delete a round |
| Full screen | Every court with names as large as fit, the timer and who is resting | The host's controls are always showing. Tapping New round twice quickly draws one round. Players see only Exit |
| My stats | A session picker, wins and losses, win rate and points. All sessions lists each session's result, and one session lists its games and rests. Results with each partner and against each opponent | Pick a session, switch between partners and opponents, sort the table by its headings. Organisers pick a player to view it as, or switch to Everyone |
| Everyone's stats (organiser) | A session picker, totals, the games in one session, rankings, games and rests, and one player's pairings | Pick a session or a player, rank by adjusted, wins or points, sort a table by its headings |
| Groups admin (super admin) | Every group with its name, number of players and organisers, and both codes, hidden until tapped. Each one opens and closes by its heading, and starts closed unless it's new. The phone remembers which are open. | Search by the start of any word in a name, add, rename, archive, restore or delete a group, tap a code to show it or hold it to copy it, copy an organiser invite (app link and organiser code) |
| Venues (organiser) | Saved venues with address, price, cancellation notice and a booking link. Racquet hire and notes are only in the venue's form | Search by the start of any word in a name or address, open the map, book online or by email, add, edit or archive a venue |
| Group (organiser) | The group's name, with the current player and organiser codes at the top, hidden until tapped, then player names with organisers ticked | Tap either code to show or hide it, hold it to copy it, make a new one, copy an invite (app link and player code), add, rename or remove a player, make someone an organiser. Removing another organiser or taking the role away makes a new organiser code |

### Visual style

- Two fonts: Bebas Neue for page titles, a player's own court and full screen headings, and Inter for everything else.
- The "Are you playing?" box is soft apricot (#FFDDC2) with a deeper apricot outline (#C9783A) until the player answers. In and Out look the same until one is chosen.
- Colours: background #EFF6F1, cards #FFFFFF, court green #0B5D52, ball yellow #D6E832 with text #525900, main text #14241F, soft text #566861, lines #D7E4DD, owing and warnings #B83A26 on #F9E4DF. Light theme only.
- Four text sizes: page titles (36px), the round, timer, court numbers and a page's venue name (22px), normal text (16px, bold for headings, card first lines and main buttons), and hints, labels, court names and small buttons (14px). The clock picker's digits and am/pm buttons, the card with your own court and full screen have their own sizes.
- Text grows with the text size set on the phone. On Android it stays one step smaller than the setting, and never goes below the sizes above. Rows wrap to make room, and wide tables scroll sideways. Page titles, the bottom menu, the calendar and full screen buttons grow less.
- The menu on the Groups admin page only has Use another code and Cancel.
- Every card starts with a bold heading. A session's card starts with its date instead.
- Buttons with text have no icon, except in full screen.
- The location on a session is a white card with a green map pin, the venue name in bold and the address underlined. Tapping them opens Google Maps. On a session, the hours and courts booked are below in bold, and organisers also see the last day to call the venue.
- Every session card has the same layout: date and time in bold, venue, then a grey details line with one status label at the bottom right. Anything else about the session is plain text, never a second label.
- A row of options, such as even matching, has buttons of equal width that fill the row.
- Buttons are at least 44px tall, with 8px between them. No tap area is smaller than 24px.
- Forms open at the top of the screen, with the keyboard closed until a box is tapped. With the keyboard open, the form fits the space above it and its buttons stay in view.
- Search boxes match names that start with what is typed, in alphabetical order. When no name matches exactly, the list offers to add it: to anyone joining with the player code, and to everyone in Add other players. Names already in the session show as already signed up.
- Copy link, Message and Add to calendar are the same size and share one row on a session, in that order. Players don't see Message.
- Edit is a text link at the top right of a session or vote, level with its title. Only organisers see it.
- The RSVP box comes before the player count and cost.

## Messages and calendar

The app writes each message, and the organiser pastes it into the group chat. Every message except a cancellation and the cost per person includes the session's own link.

| Message | Example |
| --- | --- |
| Vote | Pickleball: which times suit? Wed 6 Jan, 6:00pm at Example Courts; Thu 7 Jan, 6:30pm at Example Hall. Please vote here. |
| Locked in | Pickleball is on: Sat 2 Jan, 9:00am-11:00am, Example Courts. 3 spots left. RSVP by Thu 31 Dec. |
| Changed | Pickleball has changed: Sat 2 Jan, 11:00am-1:00pm, Example Courts. Can't make it? Update your RSVP by Thu 31 Dec. |
| Cancelled | Pickleball is cancelled: Sat 2 Jan, 9:00am-11:00am, Example Courts. Please remove it from your calendar. |
| Open spot | A spot has opened for Sat 2 Jan, 9:00am. Reply In on the app if you want to play. |
| Payment | Pickleball on Sat 2 Jan came to $8.35 each. Still to pay: Sam, Kat. |
| Cost per person | Sat 2 Jan, 9:00am-11:00am @ Example Courts. $12.00 per person, please PayID to |

The cost per person is the price with the current players, or the final cost once it is finalised. The organiser adds their number at the end.

The calendar button adds an entry called "Pickleball @ Venue name", with the session's link in the notes. It has the session's start and end time, with the venue name and address as the location so maps can open it. Times use Brisbane time.

A calendar entry does not update itself after it is added. If the time or venue changes, the app offers a change message to paste, and players add the session again.

### Player list

On an upcoming session, organisers can copy the player list. It has one name per line, with guests after their host. Pending players are left out.

### Links

- Each session and vote has its own link. Anyone in the group can copy it.
- The address also changes for Venues, Group, the courts, the host's tabs and full screen, so any page can be shared or refreshed.
- A link opens its page directly. Someone who has not joined enters the code and picks a name first, then lands on it.
- A link to one of the host's tabs shows everyone else the courts.
- A Stats link opens the stats of the person using it. An organiser's link to the group's stats is separate.
- A player who opens a link to the group's stats, Venues or Group sees the sessions list with "Only organisers can open that page".
- A link to a removed session opens the sessions list with "That session is no longer listed".
- The link reveals nothing without a code. In the real app, session IDs are random so they cannot be guessed.

## Access and data

Everyone uses the shared link and one code box. The player code opens the player view. The organiser code opens the organiser view, and works only for people marked as organisers. Only organisers can create sessions, lock in times or change costs.

An organiser marks others as organisers in the Group tab. There is always at least one organiser. Someone who loses the role drops back to the player view. The app makes both codes when the group is added. The first group's are set when the app goes live. While there are no organisers, the organiser code asks for a name and that person becomes the first organiser. Players then join with the player code, or an organiser adds them. Each phone remembers the name chosen, and tapping the name at the top right opens a menu to switch player or use another code. Organisers can also switch between organiser and player view there in one tap, without a code, staying on the same session. The code is asked for again only on a new phone or browser, after browser data is cleared, or when an organiser makes a new code. Changing the super admin code signs out everyone who used the old one.

Picking a name is not proof of identity, so a player could change someone else's RSVP. Each session keeps a short list of recent changes, seen only by organisers, so mistakes are easy to spot and fix.

**Stored**

- First names or nicknames
- Votes and RSVPs
- Venue names, addresses, prices and cancellation notice
- Session times, court costs, late dropouts, waivers and paid ticks
- Hosted rounds, scores, player names, skill levels and ranks

**Never stored**

- Email addresses, phone numbers, birthdays or photos
- Bank details, PayIDs or card details (these stay in the group chat)
- Player home addresses or location
- Reasons for dropping out

**Safeguards**

- The server checks which group the person is in on every request, and finds players, venues and sessions in that group only.
- Codes are checked on the server. Group codes are stored in readable form so organisers can see them in the Group tab, and are never sent to players' phones. The super admin code is only kept as a hosting secret and needs at least 12 characters.
- Password managers can fill and save a code. Each type of code and each group has its own entry, named with the app, the type and the group. Test links use other names, so a test code can't replace a real one.
- Repeated wrong codes are slowed down, counted for each home or mobile network. A right group code doesn't reset the count.
- Removing an organiser, or taking the role away from one, sets a new organiser code in the same step.
- The page asks search engines not to list it, and uses no ads or tracking.
- Skill levels and ranks are sent to organisers' phones only.
- Sessions and their rounds are deleted 6 months after they are played.
- Venues should be public courts, not private homes.

## Build and hosting

The real app is a PWA: it opens from the link and can be added to the home screen. It follows PickleMix's colours, fonts, cards and bottom menu. Players have two tabs in the menu, Sessions and Stats. On a wide screen, the menu moves to the left side and shows only icons until it is opened. The clickable prototype is the reference for layout and flow, except its sample data and the sample codes and links on the code screen.

The Google key, the super admin code and the first group's starting codes are hosting secrets, never in the repository. Group codes are kept in the database, so organisers can change them in the Group tab. Venue search goes through the app's server, so the Google key never reaches a phone.

Venue search uses the Google Places API. It needs a Google Cloud account with billing turned on, a usage limit, and a key restricted to the Places API.

Cloudflare Workers with its D1 database is the suggested home, because one free account covers both the page and the data.

- The free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/pricing/) and [500 MB per database](https://developers.cloudflare.com/d1/platform/limits), far more than a social group needs.
- Supabase is a workable alternative, but it [pauses free projects after a quiet week](https://supabase.com/docs/guides/platform/paused-projects). That is a poor fit for occasional sessions.
- The free web address is enough to start. A custom domain is optional and costs extra.

The main tables are groups, group codes, members, venues, sessions, time options, votes, RSVPs, changes and hosted sessions. A hosted session is one row, with its players, courts and rounds kept together as JSON. Scores that players send wait in their own table until the host's phone has them.

Free plan limits were checked on 24 December 2026.

## Done when

- [ ] A new player can join and RSVP from the link without help.
- [ ] With a limit of 12, the 13th person goes to Pending.
- [ ] Adding a court suggests pending players in order, and none move without approval.
- [ ] Each example in the RSVP-by table gives the listed date.
- [ ] A new player sees no sessions until they enter the code and pick a name.
- [ ] Changing a voted time clears only that time's votes.
- [ ] The phone's back button closes one layer at a time.
- [ ] With no people set up, the organiser code creates the first organiser.
- [ ] A session link opens that session, including for someone who joins from it.
- [ ] Someone who has not paid for a finalised session sees Owing with the right amount.
- [ ] With the keyboard open, every form's Save button stays in view.
- [ ] Switching to player view shows an organiser exactly what players see.
- [ ] Dragging the clock can set any single minute.
- [ ] Adding a venue while creating a session keeps the details already entered.
- [ ] Each situation in the dropout table gives the listed result.
- [ ] $100 split between 12 shows $8.35 each.
- [ ] Add to calendar gives a calendar file on iPhone, Android and computers, with an address that opens in maps.
- [ ] The organiser code does not work for someone who is not marked as an organiser.
- [ ] Cutting a court after RSVPs close asks which late dropouts to let off.
- [ ] A new group's organiser and players see none of another group's players, venues, sessions or stats.
- [ ] Only the super admin code opens the Groups admin page, and refreshing stays there.
- [ ] The super admin can't open a group or use anything in it.
- [ ] An archived group's codes don't work until it is restored, and deleting a group leaves the others as they were.
- [ ] A player without the organiser code cannot change a session or its cost.
- [ ] Two people taking the last spot at once cannot both be confirmed.
- [ ] Hosting a planner session starts with its courts and the players who are In.
- [ ] A player's page shows a new round within 10 seconds, without refreshing.
- [ ] The Sessions tab shows a change made on another phone within about 30 seconds, without refreshing. If nothing has changed, it loads nothing.
- [ ] A change to a past session shows on the other phones too.
- [ ] Someone who arrives late plays about as often as everyone else from then on.
- [ ] A host can draw a round and reopen the app without reception, and players see it once reception is back.
- [ ] Ending a session takes it off the top of the Sessions tab and keeps its rounds.
- [ ] Two phones cannot host the same session at once.

## Decisions made

- A Yes vote becomes an In automatically when the time is locked in.
- A waived share is spread across the other players, not covered by the organiser.
- When a court is cancelled, the app suggests releasing all late dropouts, and the organiser confirms.
- Players suggest sessions in the group chat, since only organisers create them in the app.
- Past sessions are kept for six months.
