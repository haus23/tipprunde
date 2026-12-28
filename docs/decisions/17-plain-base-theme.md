# A Plain Base Theme, the Poster Theme on Top

**Status: built (2026-12-26).** Light and dark. Since 2026-12-28 plain is
what the app shows, with red as its brand color and a near-black night
surface: [18-plain-as-default.md](./18-plain-as-default.md).

## Why

The poster theme ([13](./13-public-poster-theme.md), [16](./16-poster-theme-everywhere.md))
is not settled for good. Two parts of it are: red on controls read as an
error, and one theme for the public site and the manager. The rest may still
change, or give way to another theme. That should not mean touching every
component again.

So the package holds a theme with no character of its own, and every look is
an override of it. Remove `data-theme="poster"` from `<html>` in `root.tsx` and
the plain theme shows.

## The plain theme

Close to the browser's own controls, with firmer edges. Maximum contrast is
the aim, not a gray scale.

- **Black on white by day, white on black by night.** Secondary text is
  still past 10:1 (`#404040`, `#c4c4c4`).
- **Two edge strengths.** `border-strong` (black, by night `#e0e0e0`) frames
  what you can use or what floats: inputs, buttons, checks, switches,
  popovers, dialogs, cards. `border-subtle` (about 3.5:1) separates: table
  rows, section rules, the header's edge. Black lines under every table row
  would drown the content.
- **One hue: the native blue** for the focus ring and the selection. A black
  ring next to a black edge would hardly show.
- **A restrained red for errors**, AA as text (`#a3191e`, by night
  `#ff9a94`). The poster theme takes it over: one error color for all.
  An invalid field has a red border, and a red focus ring too: the blue one
  beside it blended to purple, and hiding the red would hide the error in the
  very field to fix.
- **System font, square corners** in the package. Titles are the system
  font in bold; `rounded-full` stays round, it is form, not style.
- **Brand is the ink itself:** the podium, the logo, the active page's mark
  and the badges are black.

## Roles in the markup, looks in variables

Every place that carried the poster in a class now names its role, and the
theme fills it through variables:

| Role                        | Was                         | Now                                                   |
| --------------------------- | --------------------------- | ----------------------------------------------------- |
| Page title                  | `.poster-title`             | `page-title`, reads `--title-*`                       |
| Rule under a centered title | `.poster-title-bar`         | `page-title-rule`, `--title-rule-display`             |
| Big numbers                 | `font-display` (Anton)      | `font-display`, now a package token                   |
| Frames vs. separators       | `border-subtle` for both    | `border-strong` / `border-subtle`                     |
| Corners                     | Tailwind's radii, `rounded` | `--radius-*` per theme; bare `rounded` → `rounded-sm` |

The poster theme sets `border-strong` to its subtle value, so it looks as
before: on cream it wants soft edges.

A further theme overrides the same variables and needs no classes of its own.

## Anton is the app's, not the poster's

The package stays plain: generic means no web font. The app, though, sets
Anton as its own face above any theme — `--font-display` and the title
variables in `app.css`, outside the poster block. Tried in the browser, black
and white with Anton caps reads like a newspaper's sports page: the same
punch plain is after, where the system font looked like a form.

It also settles two things the system font left open. Sizes in the markup
(`text-3xl` and `text-4xl` titles, `text-xl leading-none` numbers) were chosen
for the narrow Anton, so titles wrap where they did. And the public layout's
preload of Anton serves every theme, not just one.

So the poster theme now adds only colors, corners and the red rule under
centered titles. A theme that wants another face overrides `--font-display`
and `--title-*` like any other variable. Plain without Anton is what the
package shows on its own; in this app it is not reached by removing the
attribute.

## Not done

- **The login mail keeps its Sand/Orange** (`_login-mail.server.ts`): mail
  clients take no custom properties, so its colors are hand-copied and
  follow neither theme. _Update 2026-12-28:_ they are the plain theme's now,
  still copied by hand.
- **No switch in the UI.** Plain is reached by removing the attribute; a
  theme choice for users is not planned.
- **Not every page was checked in plain.** Homepage, championship page, login
  and most of the manager were; the leagues, import and security pages and
  the round dialogs were not.
