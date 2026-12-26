# Theme

`@tipprunde/theme` (`packages/theme/src/theme.css`) holds the **plain
theme**: the system font, black on white (white on black by night), square
corners, firm borders, and a native blue for focus and selection. Apps import
it with `@import "@tipprunde/theme"` and dress it up by overriding its
variables. Why, and what plain looks like, in
[17-plain-base-theme.md](./decisions/17-plain-base-theme.md).

## Color Tokens for tailwindcss

All Tailwind colors are defined as semantic tokens using `light-dark()` in `packages/theme/src/theme.css`. Token names follow a purpose-based convention:

```css
--background-color-surface: light-dark(...);
--text-color-app: light-dark(...);
--border-color-subtle: light-dark(...);
--ring-color-...: light-dark(...);
```

### Roles

| Tokens                                                                                  | Role                                                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `surface`, `surface-raised`, `nav-active`, `control`, `knob`                            | page, raised panels, hovered/active rows, filled controls, the knob of a switch that is off |
| `app`, `subtle`, `muted`, `placeholder`                                                 | text                                                                                        |
| `accent`, `accent-hover`, `accent-fg`, `ring-accent`, `outline-accent`, `border-accent` | controls and focus                                                                          |
| `accent-subtle`                                                                         | selection                                                                                   |
| `brand` (`bg-`, `text-`, `border-`, `text-brand-fg`)                                    | decoration only, never a control                                                            |
| `border-strong`                                                                         | frames: controls, popovers, dialogs, cards                                                  |
| `border-subtle`                                                                         | separators: table rows, section rules                                                       |
| `error`                                                                                 | errors                                                                                      |
| `inverted`                                                                              | tooltips, toasts                                                                            |

Besides colors: `--font-display` (big numbers), `--radius-*`, and the title
variables read by the `page-title` / `page-title-rule` utilities.

### Inverted surface

`--background-color-inverted` + `--text-color-inverted` form an inverted pair for tooltips/toasts — a dark surface with light text in light mode, flipping in dark mode. Utilities: `bg-inverted` / `text-inverted`.

### `@theme`, not `@theme inline`

The block is a plain `@theme`, so utilities reference the variables
(`.text-subtle { color: var(--text-color-subtle) }`) instead of baking the
values in. That is what lets an app re-skin a subtree by overriding the
variables. Do not switch it back to `inline`.

## Poster theme

The whole app, public site and manager alike, overrides the plain theme with a
cream / ink / red palette, Anton and rounded corners under
`[data-theme="poster"]` in `apps/web/app/app.css` — app-specific, so not in
this package. Light and dark as `light-dark()` pairs. Values, contrasts and
scoping in [13-public-poster-theme.md](./decisions/13-public-poster-theme.md);
why the manager has it too, and why controls are ink rather than red, in
[16-poster-theme-everywhere.md](./decisions/16-poster-theme-everywhere.md).

So in the app, `accent` means **controls** (buttons, switches, checks, links,
the focus ring) and is ink by day, cream by night. The poster red has its own
tokens, `brand`, for decoration only: title rules, the active page's mark,
the podium, the logo, unread badges. Red next to a control means an error.
The poster theme overrides every color but the errors, which come from plain.

## Enforcing the design system

Tailwind's default color palette (`red-500`, `blue-100`, etc.) is disabled via `--color-*: initial` at the top of the `@theme {}` block. All color usage must go through the semantic tokens. Do not remove this line.
