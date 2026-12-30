# Share expenses design

The look is calm and plain. Text and amounts do the work, and colour is kept for money and status.

## Type

- Inter, regular and bold only.
- Sizes come from one unit, from the pickleball planner: 16px, or more when the phone's text size is larger. Labels and hints are 0.875 of it, body text is 1, screen titles are 1.75, and the big amount is 3.
- Android Chrome follows the phone's text size through the `text-scale` tag in `index.html`, one step (1.15 times) behind it. iPhone gets `-apple-system-body` as its base font.
- Nothing is smaller than 14px at the normal setting.
- Money uses tabular figures so columns line up.

## Layout

- 8px grid. 16px page edge, 16px between blocks, 8px between buttons.
- Every tap target is at least 48px.
- At large text sizes rows wrap and long names break. The page never scrolls sideways. The home filters scroll inside their own row, and the tab bar caps its labels at 20px.

## Colour

Light and dark both use one ink, one soft surface tint and a bright page.

| Use | Light | Dark |
| --- | --- | --- |
| Page | #FBFAF6 | #141311 |
| Card | #F3EFE6 | #1F1D1A |
| Text | #17160F | #F2EFE8 |
| Secondary text | #665F54 | #ABA495 |
| Money owed to you | #25744A | #7CC79A |
| Ready to settle | #8A5800 | #E6C46A |
| Error | #B3261E | #F2B8B5 |

- Text and status colours are at least 4.5:1 on their surface in both themes. Field borders are at least 3:1.
- Status is always a word as well as a colour: Active, Ready, Settled, Archived.
- Green is for money coming in and Settled. Amber is for Ready to settle. Red is for errors only.

## Components

- Cards have no border. A list inside a card uses thin dividers.
- Reset sits at the top right of the list, level with the summary line and in line with the amounts, and shows only after the split has been changed. Its space stays reserved so the list never moves.
- Each screen has one filled button. Everything else is a soft tint or a plain text button.
- Sections that can be long (Summary, Your payments, Others, each day in the Timeline) are collapsible. They all start open.

## Money

- Amounts are whole numbers of the currency's smallest unit. JPY has none, AUD has cents.
- A typed amount rounds half up on its decimal text, so 1.005 is 1.01.
- An even split gives any odd cents one each to the first people in the list, so shares always add up to the total. A custom split is refused unless it adds up exactly.
- Formats follow the currency.

## Safe actions

- Save, Paid, Undo, Delete and Remove ignore a second tap while they run.
- A new expense carries a key from the phone, and the server records a repeated key once.
- Delete and Remove ask first. Paid has an Undo.
- A failed save shows what went wrong and keeps everything typed.
