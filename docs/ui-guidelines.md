# UI guidelines

General rules for phone and web app screens. Each app keeps its own colours, fonts and size values in its own folder. Check the list at the end before shipping a screen.

## Quick numbers

| Item | Rule | Source |
| --- | --- | --- |
| Touch targets | 48 × 48 dp, 8 dp apart. 24 px is the absolute floor | [Google](https://support.google.com/accessibility/android/answer/7101858), [web.dev](https://web.dev/articles/accessible-tap-targets), [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/) |
| Text size | Android body 16 sp, iOS body 17 pt. Never go below 11 pt | [Android](https://developer.android.com/develop/ui/compose/designsystems/material3), [Apple](https://developer.apple.com/design/human-interface-guidelines/typography) |
| Sizes per screen | Three, plus at most two large elements | [NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) |
| Contrast | 4.5:1 for text, 3:1 for large text and button edges | [MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Mobile_accessibility_checklist), [Cieden](https://cieden.com/book/atoms/button/how-to-create-button-hierarchy) |
| Spacing | 8-point grid. 4-point steps for text and inside components | [Spec](https://spec.fm/specifics/8-pt-grid) |
| Colour split | About 60% dominant, 30% secondary, 10% accent | [UX Planet](https://uxplanet.org/the-60-30-10-rule-a-simple-way-to-creating-catchy-user-interfaces-e9e2cf957213) |
| Navigation bar | 3 to 5 destinations. One highest-importance action | [Android](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) |
| Corner radius | Material scale: 4, 8, 12, 16, 24 | [Android](https://developer.android.com/develop/ui/compose/designsystems/material3) |

## Hierarchy

- Make the most important thing the biggest. Limit large elements to about two per screen. ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/))
- Hierarchy comes from contrast with the surroundings, not from colour itself. Bold, size and space all count. ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/))
- Put related items close together and separate groups with space. Use borders and backgrounds sparingly. ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/))
- Squint test: blur the screen. The main thing should still stand out.

## Type

- Android's default scale: body 16 / 14 / 12 sp, titles 22 / 16 / 14 sp, labels 14 / 12 / 11 sp. ([Android](https://developer.android.com/develop/ui/compose/designsystems/material3))
- iOS: 17 pt default, 11 pt minimum. ([Apple](https://developer.apple.com/design/human-interface-guidelines/typography))
- Avoid thin and light weights. Use regular and bold. ([Apple](https://developer.apple.com/design/human-interface-guidelines/typography))
- One typeface. Build hierarchy with weight, size and colour. ([Apple](https://developer.apple.com/design/human-interface-guidelines/typography))
- Sentence case for labels. Keep capitals for short section labels. ([Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design))
- Numbers that stack in columns use tabular figures, so the digits line up. ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric))

## Colour

- One dominant neutral, one secondary tint, one accent. ([UX Planet](https://uxplanet.org/the-60-30-10-rule-a-simple-way-to-creating-catchy-user-interfaces-e9e2cf957213))
- About two main and two supporting colours in total. Saturated colour is for what matters. ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/))
- Material builds a scheme from five key colours and always pairs a colour with its "on" colour for text. A mismatched pair gives poor contrast. ([Android](https://developer.android.com/develop/ui/compose/designsystems/material3))
- Never rely on colour alone. Roughly 10% of people have colour blindness. ([UX Planet](https://uxplanet.org/the-practical-guide-to-designing-great-fintech-apps-ee0340c52dfb))

## Surfaces and cards

- Cards suit browsing mixed items. Use a plain list for similar items or when people compare. ([NN/g](https://www.nngroup.com/articles/cards-component/))
- A card needs a background that differs from the page. Cards take more room than rows. ([NN/g](https://www.nngroup.com/articles/cards-component/))
- One container level. No card inside a card.

## Buttons and navigation

- One primary (filled) button per view. Everything else is secondary or tertiary. ([Cieden](https://cieden.com/book/atoms/button/how-to-create-button-hierarchy))
- Button text 4.5:1, button edge 3:1. Heights of 48 for the main buttons. ([Cieden](https://cieden.com/book/atoms/button/how-to-create-button-hierarchy))
- Destructive actions are less prominent and sit away from everyday buttons. ([Cieden](https://cieden.com/book/atoms/button/how-to-create-button-hierarchy))
- Name buttons for what they do ("Create group"), not "Submit". ([Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design))
- On Android, a navigation bar holds three to five top-level destinations. A floating action button is for the single most important action. ([Android](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns))

## Touch and spacing

- 48 dp targets with 8 dp between them. ([Google](https://support.google.com/accessibility/android/answer/7101858))
- A 24 px icon reaches 48 with padding. ([web.dev](https://web.dev/articles/accessible-tap-targets))
- Use multiples of 8 for layout and padding. Use 4-point steps for text and small gaps. ([Spec](https://spec.fm/specifics/8-pt-grid))
- Keep margins and padding the same from screen to screen. ([Spec](https://spec.fm/specifics/8-pt-grid))

## Money and numbers

- Format amounts for the user's locale. Show two decimals. Leave room for long amounts. ([UX Planet](https://uxplanet.org/the-practical-guide-to-designing-great-fintech-apps-ee0340c52dfb))
- If a font lacks a currency symbol, use the ISO code (JPY). ([UX Planet](https://uxplanet.org/the-practical-guide-to-designing-great-fintech-apps-ee0340c52dfb))
- Don't show outgoing amounts in red. Keep red for real problems. Colour the money coming in. ([UX Planet](https://uxplanet.org/the-practical-guide-to-designing-great-fintech-apps-ee0340c52dfb))
- Rank data with size, weight and colour, with generous space around the key figure. ([UX Planet](https://uxplanet.org/the-practical-guide-to-designing-great-fintech-apps-ee0340c52dfb))

## Forms

- Labels above fields. Never use the placeholder as the label. ([Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design))
- One column, few fields, the right input type for the right keyboard. ([Smashing](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design))
- Keep the save button disabled until the required fields are filled. ([Pratt IxD on Splitwise](https://ixd.prattsi.org/2017/09/design-critique-splitwise-iphone-app/))
- Anything tappable needs a clear signifier. A grey bubble that looks like a label wasn't read as a button. ([Pratt IxD on Splitwise](https://ixd.prattsi.org/2017/09/design-critique-splitwise-iphone-app/))

## Dark theme

- Offer it, follow the phone's setting, and keep it consistent on every screen. ([NN/g](https://www.nngroup.com/articles/dark-mode/))
- Small text is hardest to read on dark, so keep sizes generous. ([NN/g](https://www.nngroup.com/articles/dark-mode/))

## Before shipping

- [ ] Squint test passes on each screen
- [ ] One filled button per screen
- [ ] No text under the app's minimum size, three content sizes
- [ ] Every target 48 px or more, 8 apart
- [ ] No card inside a card
- [ ] Every colour carries meaning, and red is only for errors
- [ ] Contrast checked in light and dark
- [ ] Amounts line up and long amounts fit
