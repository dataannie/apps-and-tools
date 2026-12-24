# Pickleball session planner: app spec

24 December 2026

A small web app for a group of any size to vote on times, see who is playing, manage extra players and split court costs. Members open a shared link, enter a group code and pick their name before they see any sessions. Nobody needs an account.

## Scope

Version 1 covers one group, with one or more organisers. The group has no minimum or maximum size, and members can be added or removed at any time.

**In version 1**

- Voting on proposed times
- RSVPs, adding other players and a pending list
- Saved venues with name, address, usual price and cancellation notice
- Cost per person and paid ticks
- Copy-to-group-chat messages and an add to calendar button

**Not in version 1**

- An automatic waitlist
- Rotating partners and matchups (the existing matchup app may be combined later)
- Taking payments, or balances carried between sessions
- Phone notifications
- Booking courts through a venue's system

## How a session runs

1. **Propose.** An organiser offers one or more times, or skips voting when the time is already settled.
2. **Vote.** Members answer Yes or No for each time.
3. **Lock in.** The organiser picks a time and sets the venue, courts, length, player limit, cost and RSVP-by date. Yes voters become In, in the order they voted, up to the limit.
4. **RSVP.** Everyone else answers In or Out. Anyone over the limit goes to Pending.
5. **Adjust.** The organiser adds a court, extends the hours, raises the limit, approves pending players or cancels a court.
6. **Play and settle.** The organiser finalises the cost, shares the amount each person owes and ticks off who has paid.

## Rules

### Setting up a session

- Dates are picked from a month calendar with a Today button. A new session starts on today at the next full hour. Tapping a date picks it and closes the calendar. A small Today link highlights today without picking it. Times are picked on a clock face: tap the hour or minute to change it, tap a label, or drag for any single minute. A keyboard button allows typing.
- The first screen asks for the start, the venue and whether the group votes on times (off by default). A vote can leave the venue as "Not decided yet". The chosen venue carries through to lock-in.
- The venue list includes "Add new venue". Typing a name shows Google Maps suggestions that fill in the name and address, and an address can also be typed by hand. Saving it selects the venue and keeps everything already filled in.
- Tapping a number opens the phone's number pad with the old value selected. This covers courts, hours, player limit and price.
- Dates and times read "Mon 28 Dec, 6:30pm-8:30pm". Minutes and am or pm always show.
- The organiser who creates a session is In by default and can change to Out. A session locked in from a vote uses the votes instead.
- The price per court hour fills in from the venue and can be changed for one session. Later changes to the venue's price or notice do not affect sessions already created.

### Editing a session

- The organiser can edit the time and venue at any time until the cost is finalised. Everyone stays In.
- The RSVP-by date and price update unless they were set by hand.
- During a vote, the organiser can change the venue and add, change or remove times. Changing a time clears its votes.
- A change to the time or venue brings up a ready-made group chat message.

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

- Each session has its own player limit, which the organiser can set to any number and change at any time. The app suggests 6 per court and updates that as courts change. A limit typed by hand, such as 8 players on 1 court, is kept.
- Session length starts at 2 hours, which is also the minimum.
- Raising the limit moves nobody automatically. The app suggests pending players in the order they joined, and the organiser approves them.
- When a confirmed player drops out, the app suggests the first pending player. The organiser can approve them or choose someone else.
- Lowering the limit removes nobody. The app shows how many players the session is over by.
- Any member can add another group member or someone new from a searchable drop-down. Someone new joins the members list too. Organisers can pick several people at once, and they sign up in the order they were picked. An added member pays their own share, and the organiser's recent changes show who added them.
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

### Splitting the cost

- Share = total court cost ÷ number of people who owe, rounded up to the next 5 cents.
- A host pays for any guests in an older session.
- Example: 2 courts × 2 hours × $25 an hour = $100. Split between 12 players, that is $8.35 each.
- Waiving a charge spreads that share across everyone else. The organiser sees the new amount straight away and can undo it.
- Until RSVPs close, the app shows the price with every spot taken, labelled "each if full", and the price with the players signed up so far, labelled "each now". After that it shows the real split as an estimate until the organiser finalises it.

## Screens

The app is designed for phones first, with the main action on each screen reachable in one tap. Text is kept short: labels and messages say what something does or what to do next, and nothing else. Venue addresses open in Google Maps. The phone's back button closes the top layer (clock or calendar, then form, then session or tab) and leaves the app only from the Sessions list.

| Screen | Shows | Actions |
| --- | --- | --- |
| Join | One code box for the member or organiser code, then a searchable drop-down of names in alphabetical order. The organiser code lists organisers only. No sessions or menu until a name is picked | Enter the code, then pick a name or add one from the search |
| Sessions | Upcoming sessions, soonest first, then open votes, then past sessions with the most recent first. A List / Calendar switch shows a month view instead, with the date circled in green when the viewer is signed up (In, Pending or voted Yes) and a gold dot under it when they are not. Past sessions use lighter shades and cancelled ones a grey dot. Upcoming cards show players signed up and the member's own status. Past cards show Attended or Not attended, the number of players, and a label of Owing or Paid with the amount, guests included; organisers also see how many are unpaid. Attended means the person was In when it took place. A drop-down filters past sessions: Not cancelled (default), Attended, Not attended, Cancelled or All. An organiser removes a no-show from the player list | Open a session; in the calendar, tap a day to see its sessions, or for organisers start a new one |
| Vote | Venue, then a compact list with one row per time and its yes count. Tapping the count shows who | Yes or No on each row; one "Lock in a time" button for the organiser, with the most popular time selected |
| Session | Time, duration, number of courts, venue, spots left, plain numbered lists of players and pending, cost per person. No court allocations | RSVP, add other players, add to calendar |
| Session (organiser extras) | Last day to call the venue, cost breakdown, late dropouts, paid ticks, recent changes | Edit (time, venue, courts, hours, limit, price, RSVP date), Message, cancel, restore or delete the session at the bottom of the page, remove a player with a two-tap ✕, approve pending when there is a spot, waive a charge, finalise the cost once RSVPs close |
| Venues (organiser) | Saved venues with address, price and cancellation notice | Add, edit or archive a venue |
| Group (organiser) | Current member and organiser codes at the top, then member names with organisers ticked | Change either code, copy an invite (app link and member code), add, rename or remove a member, make someone an organiser. Removing another organiser or taking the role away asks for a new organiser code |

### Visual style

- Two fonts: Bebas Neue for the page title only, and Inter for everything else.
- Colours: background #EFF6F1, cards #FFFFFF, court green #0B5D52, ball yellow #D6E832 with text #525900, main text #14241F, soft text #566861, lines #D7E4DD, owing and warnings #B83A26 on #F9E4DF. Light theme only.
- Three text sizes: page title (36px), normal text (16px, bold for headings, card first lines and buttons), and hints and labels (14px). The clock picker's digits are the one exception.
- Every session card has the same layout: date and time in bold, venue, then a grey details line with one status label at the bottom right. Anything else about the session is plain text, never a second label.
- Main buttons are at least 44px tall. No tap area is smaller than 24px.
- Forms open at the top of the screen, with the keyboard closed until a box is tapped. With the keyboard open, the form fits the space above it and its buttons stay in view.
- Search boxes match names that start with what is typed, in alphabetical order. When no name matches exactly, the list offers to add it: to anyone joining with the member code, and to everyone in Add other players. Names already in the session show as already signed up.
- A session's Message, Copy link and Edit buttons sit together in that order. Members see Copy link only.

## Messages and calendar

The app writes each message, and the organiser pastes it into the group chat. Every message except a cancellation includes the session's own link.

| Message | Example |
| --- | --- |
| Vote | Pickleball at Example Courts: which times suit? Wed 6 Jan, 6:00pm; Thu 7 Jan, 6:30pm. Please vote here. |
| Locked in | Pickleball is on: Sat 2 Jan, 9:00am-11:00am, Example Courts. 3 spots left. RSVP by Thu 31 Dec. |
| Changed | Pickleball has changed: Sat 2 Jan, 11:00am-1:00pm, Example Courts. Can't make it? Update your RSVP by Thu 31 Dec. |
| Cancelled | Pickleball is cancelled: Sat 2 Jan, 9:00am-11:00am, Example Courts. Please remove it from your calendar. |
| Open spot | A spot has opened for Sat 2 Jan, 9:00am. Reply In on the app if you want to play. |
| Payment | Pickleball on Sat 2 Jan came to $8.35 each. Still to pay: Sam, Kat. |

The calendar button adds an entry called "Pickleball @ Venue name", with the session's link in the notes. It has the session's start and end time, with the venue name and address as the location so maps can open it. Times use Brisbane time.

A calendar entry does not update itself after it is added. If the time or venue changes, the app offers a change message to paste, and members add the session again.

### Player list

On an upcoming session, organisers can copy the player list. It has one name per line, with guests after their host. Pending players are left out.

### Session links

- Each session and vote has its own link. Anyone in the group can copy it.
- The link opens that session directly. Someone who has not joined enters the code and picks a name first, then lands on it.
- A link to a removed session opens the sessions list with "Session not found".
- The link reveals nothing without a code. In the real app, session IDs are random so they cannot be guessed.

## Access and data

Everyone uses the shared link and one code box. The member code opens the member view. The organiser code opens the organiser view, and works only for people marked as organisers. Only organisers can create sessions, lock in times or change costs.

An organiser marks others as organisers in the Group tab. There is always at least one organiser. Someone who loses the role drops back to the member view. The two codes must differ. Both codes are set when the app goes live, before the link is shared. While there are no organisers, the organiser code asks for a name and that person becomes the first organiser. Members then join with the member code, or an organiser adds them. Each phone remembers the name chosen, and tapping the name at the top right opens a menu to switch player or use another code. Organisers can also switch between organiser and member view there in one tap, without a code, staying on the same session. The code is asked for again only on a new phone or browser, after browser data is cleared, or when the organiser changes the code.

Picking a name is not proof of identity, so a member could change someone else's RSVP. Each session keeps a short list of recent changes, seen only by organisers, so mistakes are easy to spot and fix.

**Stored**

- First names or nicknames
- Votes and RSVPs
- Venue names, addresses, prices and cancellation notice
- Session times, court costs, late dropouts, waivers and paid ticks

**Never stored**

- Email addresses, phone numbers, birthdays or photos
- Bank details, PayIDs or card details (these stay in the group chat)
- Member home addresses or location
- Reasons for dropping out

**Safeguards**

- Codes are checked on the server. They are stored in readable form so organisers can see them in the Group tab, and are never sent to members' phones. They should not be reused from anywhere else.
- Repeated wrong codes are slowed down, counted for each home or mobile network.
- Removing an organiser, or taking the role away from one, sets a new organiser code in the same step.
- The page asks search engines not to list it, and uses no ads or tracking.
- Sessions are deleted 6 months after they are played.
- Venues should be public courts, not private homes.

## Build and hosting

The real app is a PWA: it opens from the link and can be added to the home screen. It follows PickleMix's colours, fonts, cards and bottom menu. Members see no bottom menu, since they have only one tab. The clickable prototype is the reference for layout and flow, except its sample data and the sample codes and links on the code screen.

The Google key and the starting value of both codes are hosting secrets, never in the repository. After first use the codes are kept in the database, so organisers can change them in the Group tab. Venue search goes through the app's server, so the Google key never reaches a phone.

Venue search uses the Google Places API. It needs a Google Cloud account with billing turned on, a usage limit, and a key restricted to the Places API.

Cloudflare Workers with its D1 database is the suggested home, because one free account covers both the page and the data.

- The free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/pricing/) and [500 MB per database](https://developers.cloudflare.com/d1/platform/limits), far more than a social group needs.
- Supabase is a workable alternative, but it [pauses free projects after a quiet week](https://supabase.com/docs/guides/platform/paused-projects). That is a poor fit for occasional sessions.
- The free web address is enough to start. A custom domain is optional and costs extra.

The database needs seven small tables: members, venues, sessions, time options, votes, RSVPs and changes. Keeping member names in their own table leaves room to share them with the matchup app later.

Free plan limits were checked on 24 December 2026.

## Done when

- [ ] A new member can join and RSVP from the link without help.
- [ ] With a limit of 12, the 13th person goes to Pending.
- [ ] Adding a court suggests pending players in order, and none move without approval.
- [ ] Each example in the RSVP-by table gives the listed date.
- [ ] A new member sees no sessions until they enter the code and pick a name.
- [ ] Changing a voted time clears only that time's votes.
- [ ] The phone's back button closes one layer at a time.
- [ ] With no people set up, the organiser code creates the first organiser.
- [ ] A session link opens that session, including for someone who joins from it.
- [ ] Someone who has not paid for a finalised session sees Owing with the right amount.
- [ ] With the keyboard open, every form's Save button stays in view.
- [ ] Switching to member view shows an organiser exactly what members see.
- [ ] Dragging the clock can set any single minute.
- [ ] Adding a venue while creating a session keeps the details already entered.
- [ ] Each situation in the dropout table gives the listed result.
- [ ] $100 split between 12 shows $8.35 each.
- [ ] Add to calendar gives a calendar file on iPhone, Android and computers, with an address that opens in maps.
- [ ] The organiser code does not work for someone who is not marked as an organiser.
- [ ] Cutting a court after RSVPs close asks which late dropouts to let off.
- [ ] A member without the organiser code cannot change a session or its cost.
- [ ] Two people taking the last spot at once cannot both be confirmed.

## Decisions made

- A Yes vote becomes an In automatically when the time is locked in.
- A waived share is spread across the other players, not covered by the organiser.
- When a court is cancelled, the app suggests releasing all late dropouts, and the organiser confirms.
- Members suggest sessions in the group chat, since only organisers create them in the app.
- Past sessions are kept for six months.
