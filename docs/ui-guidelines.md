# UI guidelines

General rules for phone and web app screens. Each rule is tagged:

- **Required**: a standard. WCAG 2.2 AA unless stated.
- **Preferred**: a convention or good practice. Break it only with a reason.

Colours, fonts and size values belong to each app, not to this guide.

## Touch targets

- **Required** (web): targets are at least 24 × 24 CSS px, or have 24 px of clear space around them, or meet another listed exception. [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- **Preferred**: aim for 48 dp on Android and 44 pt on iOS (28 pt is Apple's minimum), and 48 CSS px on the web. Keep targets 8 dp apart. [Android](https://support.google.com/accessibility/android/answer/7101858), [Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility), [web.dev](https://web.dev/articles/accessible-tap-targets)
- **Preferred**: the icon size is not the hit area. A 24 px icon reaches 48 with padding on its tappable container. [web.dev](https://web.dev/articles/accessible-tap-targets)

## Text

- **Required**: text resizes to 200% without losing content or function. [WCAG 1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)
- **Required**: content reflows at 320 CSS px wide with no two-way scrolling, except content that needs two dimensions, such as data tables. [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
- **Preferred**: follow the OS text-size setting, and test every screen with enlarged text. Apple suggests allowing at least 200%. [Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- **Preferred**: Apple's defaults are 17 pt body and 11 pt minimum. An app that sets its own sizes can go above these. Thin weights need larger text. [Apple](https://developer.apple.com/design/human-interface-guidelines/typography)
- **Preferred**: one typeface, regular and bold weights, sentence case for labels.
- **Preferred**: use tabular figures for numbers that stack in columns. [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric)

## Contrast and colour

- **Required**: text is 4.5:1 against its background. Large text (18 pt, or 14 pt bold) is 3:1. [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- **Required**: the parts of a control needed to identify it and its states (borders, icons, selected and focus states), and graphics needed to understand content, are 3:1. This covers more than button edges. [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- **Required**: colour is never the only signal. Add a word, icon or shape. [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- Disabled controls have no contrast minimum. If one stays disabled, say why.
- **Preferred**: check every combination in light and dark, including error messages. [Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- **Preferred**: a 60% dominant, 30% secondary, 10% accent split is a design convention, not a standard.
- **Preferred**: keep red for errors and destructive actions. Use colour for what matters.

## Hierarchy and surfaces

- **Preferred**: the most important element is the biggest. Use no more than three sizes and two large elements per screen. [NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)
- **Preferred**: hierarchy comes from contrast in value and saturation, and groups come from proximity and white space. [NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)
- **Preferred**: squint test. Blur the screen and the main thing should still stand out.
- **Preferred**: cards suit browsing different kinds of items. Use a list when people compare similar items. A card's background differs from the page. [NN/g](https://www.nngroup.com/articles/cards-component/)
- **Preferred**: avoid a card inside a card. This is a style choice, not an accessibility rule.
- **Preferred**: use a spacing grid, such as 8-point with 4-point steps inside components, and keep margins the same on every screen.

## Buttons and navigation

- **Preferred**: one visually dominant primary action for the main task. Secondary actions are less prominent unless the task needs equally important alternatives.
- **Preferred**: destructive actions are less prominent and sit away from everyday buttons.
- **Preferred**: name buttons for what they do ("Create group"), not "Submit". [Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design)
- **Preferred** (Android): a navigation bar holds three to five destinations at the same level. A floating action button is for the single most important action. [Android](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns)

## Forms

- **Required**: every input has a label or instructions. [WCAG 3.3.2](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html)
- **Required**: an input error is identified and described in text. [WCAG 3.3.1](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html)
- **Preferred**: labels above fields, never the placeholder as the label. One column, and the input type that brings up the right keyboard. [Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design)
- **Preferred**: keep Save visible. Validate required fields, explain the problem beside the field, and keep what the person typed.
- **Preferred**: anything tappable looks tappable.

## Accessibility

- **Required**: everything works with a keyboard. [WCAG 2.1.1](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html)
- **Required**: the keyboard focus indicator is visible. [WCAG 2.4.7](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)
- **Required**: controls have a name and role that screen readers can read. On Android, give each control a unique label and mark decorative icons as decorative. [WCAG 4.1.2](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html), [Android](https://developer.android.com/guide/topics/ui/accessibility/principles)
- **Required**: the reading order matches the meaning. [WCAG 1.3.2](https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html)
- **Required**: status messages such as errors and saved confirmations reach screen readers without moving focus. [WCAG 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

## Money and numbers

- **Preferred**: format amounts for the transaction currency and the user's locale. Use the currency's own decimal places (JPY has none, USD has two). `Intl.NumberFormat` does this. [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat)
- **Preferred**: make negative amounts explicit with a sign or brackets, not colour alone. [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat)
- **Preferred**: if a font lacks a currency symbol, show the ISO code.
- **Preferred**: long amounts and long names wrap or resize. They never truncate or overlap.
- **Preferred**: split in the currency's smallest unit. Shares add up exactly to the original amount. Give any remainder to a defined person, in a fixed order, so the same split always gives the same result.

## Preventing money mistakes

- **Required**: for financial transactions, at least one of these holds: the submission can be reversed, the input is checked and can be corrected, or the person reviews and confirms before it is final. [WCAG 3.3.4](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html)
- **Preferred**: show the amount, who is involved and each person's share before saving.
- **Preferred**: block duplicate submissions while a save is in progress.
- **Preferred**: prefer undo to confirmation dialogs. Confirm only what can't be undone, never routine actions. [NN/g](https://www.nngroup.com/articles/confirmation-dialog/), [NN/g](https://www.nngroup.com/articles/user-control-and-freedom/)
- **Preferred**: deleting an expense, removing a person and editing a settled item say what changes in the balances. Offer undo, or a way to restore.

## States and feedback

- **Preferred**: every action gives visible feedback: saved, failed, or in progress. [NN/g](https://www.nngroup.com/articles/visibility-system-status/)
- **Preferred**: loading shows an indicator. Empty lists say what belongs there and how to add it, and don't appear while loading. [NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)
- **Preferred**: a failed request says what failed and how to retry, and keeps the person's input.
- **Preferred**: an app that works offline shows pending items and whether they synced. Skip this if the app needs a connection.

## Dark theme

- **Preferred**: offer it, follow the system setting, and keep it consistent on every screen. [NN/g](https://www.nngroup.com/articles/dark-mode/)
- **Preferred**: small text is harder to read in dark mode, so keep sizes generous. [NN/g](https://www.nngroup.com/articles/dark-mode/)

## Responsive layout

- **Preferred**: test a small phone, a tablet, a desktop browser, landscape, enlarged text, long names and large amounts.

## Before shipping

Test each item and note the result.

- [ ] Squint test: the main element on each screen still stands out when blurred
- [ ] Each screen has one visually dominant primary action
- [ ] Text sizes match the app's scale, and no more than three sizes appear on a screen
- [ ] At 200% text size, nothing overlaps or disappears
- [ ] At 320 CSS px wide, nothing needs two-way scrolling
- [ ] Every target meets the app's size goal, and none is under 24 CSS px on the web
- [ ] Spacing follows the app's grid on every screen
- [ ] Text is 4.5:1 (3:1 if large). Control borders, icons and states are 3:1. Checked in light and dark, including errors
- [ ] No status depends on colour alone
- [ ] Every action works with the keyboard alone, and focus is visible
- [ ] A screen reader reads each control's name, the reading order and each status message
- [ ] Amounts use the right decimals for their currency, negatives are explicit, and columns align
- [ ] Shares add up exactly to the original amount, including a split with a remainder
- [ ] A very long amount and a very long name don't truncate or overlap
- [ ] Loading, empty, error and success states each show on every list and form
- [ ] A double tap on Save creates one record
- [ ] Deleting, removing a person and editing a settled item each show their effect and can be undone or confirmed
- [ ] These tasks finish without help: create a group, add an expense, split unevenly, settle balances, fix a mistake, handle a rounding difference

## Sources

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) · [Apple HIG: Typography](https://developer.apple.com/design/human-interface-guidelines/typography) · [Android: Touch target size](https://support.google.com/accessibility/android/answer/7101858) · [Android: Accessibility principles](https://developer.android.com/guide/topics/ui/accessibility/principles) · [Android: Layout and navigation patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) · [web.dev: Tap targets](https://web.dev/articles/accessible-tap-targets) · [MDN: Intl.NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat) · [MDN: font-variant-numeric](https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric) · NN/g: [visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/), [cards](https://www.nngroup.com/articles/cards-component/), [dark mode](https://www.nngroup.com/articles/dark-mode/), [confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [user control](https://www.nngroup.com/articles/user-control-and-freedom/), [system status](https://www.nngroup.com/articles/visibility-system-status/), [empty states](https://www.nngroup.com/articles/empty-state-interface-design/) · [Smashing: Mobile forms](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design)
