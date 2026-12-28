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

## One gray bar over every table (2026-12-28)

Tried in the browser after the switch, then settled:

- **A public table's head row is gray**, the closest thing to the manager's
  weight without a card.
- **Where the table sits in an accordion** (the rounds), the open
  row is the bar and the head stays plain. Two bars on top of each other were
  too much, and with every round gray it was hard to see which one was open.
- **The homepage's small tables** show no head, so they have no bar.
- **The Stadionsenf keeps its red rule.** A framed card drew the eye away from
  the table; a gray panel narrowed the text and added yet another gray.

## Extra questions without an accordion (2026-12-28)

Question, description and answer used to share one big clickable row, all
about the same size, with a thin line between the questions. An accordion
saved little: of 21 championships 19 had two questions, one had three, one
none. So every question is a block of its own, always open: a red "Frage 1", the
question, the right answer in a larger size, and its table under the gray bar.
From `lg` up they stand side by side, with question, description, answer and
table each starting on one line; below that one after the other.

Considered: only the answers folding away (one more click for what people come
for), one table for all questions (long answers such as three team names do
not fit a phone's columns), and a dialog (tears the answers from the question).
