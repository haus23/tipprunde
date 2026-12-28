# The Poster Theme Everywhere, Red Only as Decoration

**Status: built (2026-12-23), no longer shown since 2026-12-28**
([18-plain-as-default.md](./18-plain-as-default.md)). Red only as decoration
still holds.

## Why

Two observations, one cause.

- **The manager looked sober next to the public site.** Its Sand/Orange was
  a deliberate choice for a work tool ([13-public-poster-theme.md](./13-public-poster-theme.md)),
  but after two months the poster theme had won over: the manager felt like
  a different product.
- **Red controls read as errors.** On the public site the login buttons
  already looked alarming, and the chat made it plain: typing into a text box
  with a red ring felt like typing into a field that had failed validation.
  The red focus ring was only tolerable while there was hardly anything to
  type into.

Putting the poster theme on the manager as it was made the second point
worse: every switched-on switch on a championship's overview glowed red, the
primary buttons wore the same red as delete and error, and the error text
(`rgb(123,30,25)`) sat next to the accent text (`rgb(168,27,34)`) with
nothing to tell them apart.

## What

**One theme for the whole app**: `root.tsx` sets `data-theme="poster"` on
`<html>` for every path, the manager included. Its page title in the header
is set in Anton, like the public site's titles; nothing else in the manager
takes on poster devices — it stays a work tool in the poster's colors.

**Two roles for the colors:**

| Role                 | Tokens                                                                       | Light / dark   | Used for                                                                                                                                                                                                                                              |
| -------------------- | ---------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controls (`accent`)  | `bg-accent`, `text-accent`, `ring-accent`, `border-accent`, `text-accent-fg` | ink / cream    | buttons, switches, checks, links, sort icons, the focus ring                                                                                                                                                                                          |
| Decoration (`brand`) | `bg-brand`, `text-brand`, `border-brand`, `text-brand-fg`                    | the poster red | the rule under page titles, the active page's mark in the header and the manager's sidebar, ranks 1–3 and the leader's star, the Stadionsenf, the Verlauf's focused line, the chat's "Neu" line, unread badges, the logo, the navigation progress bar |

The rule: **red is never a control.** So red next to a control means an
error, and the error colors (still the theme package's) stand out again.

**Kept as they were:** the rosé of `accent-subtle` — your own row in the
tables, your own chat bubble, selected entries in the manager's lists. It
reads as a mark, not a warning, all the more next to ink controls. To be
looked at again if it starts to grate.

**Smaller changes that came with it:**

- A positive round bonus in a player's tips is plain text now; it was accent
  red next to the error red of a negative one.
- The Verlauf's hover color mixes the brand red with the text color; mixed
  with the ink accent it would have been the text color.
- The manager's switches had a fixed white knob, invisible on a cream track
  in dark mode; it takes the surface color now.
- The chat's message list can take keyboard focus (it scrolls), and shows the
  ink ring instead of the browser's default outline. The ring is drawn by its
  wrapper, above it: on the list itself, an inset ring lay under the bubbles
  and stopped short of the scrollbar.

## Not done

- **Sand/Orange stays in `@tipprunde/theme`.** The app still takes whatever
  the poster theme does not override from it, the error colors for one.
  Whether the poster theme moves into the package, and Sand/Orange goes, is
  a clean-up of its own. _Update 2026-12-26:_ Sand/Orange is gone, but the
  other way round — the package now holds a plain theme and the poster theme
  stays in the app on top of it, see
  [17-plain-base-theme.md](./17-plain-base-theme.md).
- **Contrast** was not measured again for every pair: ink on cream and cream
  on ink are the text pairs already in [13](./13-public-poster-theme.md)
  (16.8:1 and 15.5:1).
