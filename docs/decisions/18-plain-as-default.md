# The Plain Theme as Default

**Status: built (2026-12-28).** Public site and manager, light and dark.

## Why

The plain theme ([17](./17-plain-base-theme.md)) was meant as a neutral base.
Seen in use it was the better look: the manager gained most, and the poster's
cream had worn off. So the poster theme steps back. What was good about it
stays: Anton, and the red as a dab of color.

## What

- **No `data-theme` on `<html>`.** The plain theme shows.
- **Red is the app's brand color**, in `app.css`, not in the package: logo,
  podium, the active page's mark, the picked line in the Verlauf, the
  Stadionsenf's rule, badges. In ink, your own line and the leader's were hard
  to tell apart. Never on a control, as before.
- **Near-black by night**, `#121212` instead of `#000`. Pure black glared, and
  raised surfaces hardly stood out. White text is still at 18.7:1.
- **The public header is set off** from the page, gray like the manager's
  navigation, and so is the chat's title row beside it. It has a token of its
  own, `header`, because the poster theme wants it flush with the page.
- **Your own row is neutral gray between two red marks**, not the selection
  blue. A mark on the left alone made the row look cut off on the right.
  Red means "that's you" in tables and in the Verlauf; blue is left to focus
  and selection.

## The poster theme stays in the code

As a second theme it shows whether the tokens carry one. It has already paid
off twice: `header` and `own-row` exist because the two themes differ there.
No color token is removed just because plain does not need it.

## Considered and dropped

**Cards around the public tables.** The manager's cards separate work areas
on one page. A public page is one table that structures itself, and on a phone
frame and padding cost width. The manager's own master-data lists have no
card either, and look just as strong.

## Open

Gray head rows (the tables' heads, the rounds on the match list) and a card
for the Stadionsenf: to be tried in a change of their own.
