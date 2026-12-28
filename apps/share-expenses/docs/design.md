# Share expenses design

The look is calm and plain. Text and amounts do the work, and colour is kept for money and status.

## Type

- Inter, regular and bold only.
- Sizes are in rem so they follow the phone's or browser's text size: 1rem for labels and hints, 1.125rem for body text, 1.75rem for screen titles, 3rem for the big amount.
- Nothing is smaller than 1rem.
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
- Reset shows only after the split has been changed, away from Save.
- Each screen has one filled button. Everything else is a soft tint or a plain text button.
- Sections that can be long (Summary, Your payments, Others, each day in the Timeline) are collapsible. Balances sections start open and Timeline days start closed.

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

## Receipts

- One optional JPEG or WebP photo per expense, shrunk to 1600px on the long side on the phone.
- Stored in R2 under the group and expense, served only to group members, and deleted with the expense.
- Only whoever added the expense, or an organiser, can add, replace or remove it. A failed upload never undoes the saved expense.
