# Design Tokens

## Breakpoints

Custom breakpoints defined in `@tipprunde/theme`. Tailwind's default breakpoints are kept unchanged.

| Token              | Utility prefix | Value            | Origin  |
| ------------------ | -------------- | ---------------- | ------- |
| `--breakpoint-xs`  | `xs:`          | `30rem` (480px)  | Custom  |
| `--breakpoint-sm`  | `sm:`          | `40rem` (640px)  | Default |
| `--breakpoint-md`  | `md:`          | `48rem` (768px)  | Default |
| `--breakpoint-lg`  | `lg:`          | `64rem` (1024px) | Default |
| `--breakpoint-xl`  | `xl:`          | `80rem` (1280px) | Default |
| `--breakpoint-2xl` | `2xl:`         | `96rem` (1536px) | Default |

All breakpoints are mobile-first (`min-width`). Use `max-xs:`, `max-sm:` etc. for max-width variants.

One app-specific breakpoint lives in `apps/web/app/app.css`, not in the theme
package: `--breakpoint-dock` (`dock:`, `85rem`, 1360px) — from there the chat
is a column beside the content instead of a drawer (see
[web-shell.md](./web-shell.md)). The header also switches at two arbitrary
widths, `max-[360px]:`, for the narrowest phones.

### Measured device widths (2026-11)

From the legacy app, per device (not per visit), anonymous, with bots removed
(an 800×800 "device" was one). The basis for where the layout switches — check
a new breakpoint against it rather than guessing.

| Width        | Share | Note                                                                                                |
| ------------ | ----: | --------------------------------------------------------------------------------------------------- |
| < 340 px     |  11 % | split about evenly between 320 and 339 px                                                           |
| 340–359 px   |   0 % |                                                                                                     |
| 360–389 px   |  13 % |                                                                                                     |
| 390–429 px   |  43 % | the largest group — the header's nav needs ≥ 390 px to stay page-centred, so it switches below `xs` |
| 430–479 px   |   2 % |                                                                                                     |
| 480–1023 px  |   0 % | no tablets, nothing at `sm` or `md`                                                                 |
| 1024–1279 px |   2 % | `lg` — the chat stays a drawer                                                                      |
| 1280–1359 px |   0 % | so the `dock` breakpoint's exact value hurts nobody                                                 |
| 1360–1535 px |   4 % | chat docked                                                                                         |
| ≥ 1536 px    |  24 % | chat docked                                                                                         |

Phones against desktops: about 70 : 30. Light against dark: the system is light
on 55 %, dark on 45 %; 94 % leave the app's scheme on "system", 3 % each pick
light or dark — so a little over half see the site light, and both schemes
matter equally.

## Easing

| Token        | Utility    | Value                            | Use case                                                      |
| ------------ | ---------- | -------------------------------- | ------------------------------------------------------------- |
| `--ease-out` | `ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | All UI interactions (overrides Tailwind's default `ease-out`) |

No other easing tokens — `ease-in-out` and `linear` retain their Tailwind defaults.

### Open: no `prefers-reduced-motion` support

Nothing in `@tipprunde/theme`, `packages/ui`, or the app honours
`prefers-reduced-motion` today. Motion-sensitive users get the full set of
transforms — the icon crossfade in the color-scheme toggle, dialog and popover
scale-ins, the sidebar's `grid-template-columns` slide.

Worth one small pass over the theme rather than per-component patches, so the
behaviour stays consistent. Reduced motion means **fewer and gentler**
animations, not none: keep opacity and colour transitions, which aid
comprehension, and drop movement and scale. Sketch:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  ::before,
  ::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

— but the blunt global version above also kills the opacity fades worth
keeping, so prefer targeting the transform-carrying utilities. Not urgent for
this audience; recorded so it is not rediscovered from scratch.

## Shadows

| Token              | Utility          | Use case                          |
| ------------------ | ---------------- | --------------------------------- |
| `--shadow-popover` | `shadow-popover` | Dropdowns, popovers, select menus |
| `--shadow-overlay` | `shadow-overlay` | Dialogs, modals, drawers          |

No other shadow values — cards and inputs rely on border + background contrast.

## Border Radius

The plain theme squares every corner off (`--radius-xs` to `--radius-xl` are
`0`); the poster theme sets them back to these. `rounded-full` is not a token
and stays round everywhere: switches, radio dots, badges. The bare `rounded`
utility is a fixed `0.25rem` in Tailwind 4, not a token, so it is not used:
`rounded-sm` instead.

| Token         | Utility      | Poster    | Use case                            |
| ------------- | ------------ | --------- | ----------------------------------- |
| `--radius-md` | `rounded-md` | `0.5rem`  | Content: cards, dropdowns, modals   |
| `--radius-sm` | `rounded-sm` | `0.25rem` | Components: buttons, inputs, badges |

## Typography

Font sizes use Tailwind v4's default scale. Line-heights are unitless
`calc(lineHeight / fontSize)` ratios (Tailwind's own form), so they scale with
the font-size instead of locking an absolute value.

**Convention: body content carries an explicit `text-base`.** Readable content —
prose, empty-state messages, data tables — sets `text-base` explicitly rather
than inheriting from `<body>`. Chrome uses fixed `text-sm` / `text-xs`. This
makes `--text-base` a single lever: override it to retune content size without
moving the chrome.

| Layer             | Sizes                  | Examples                                      |
| ----------------- | ---------------------- | --------------------------------------------- |
| Content           | `text-base` (explicit) | prose, empty states, ranking & match tables   |
| Captions / labels | `text-sm`              | nav items, menu items, subtitles, stats lines |
| Micro-labels      | `text-xs`              | table column headers, round meta              |
| Headings          | `text-lg`–`text-3xl`   | page titles, section headers                  |

When adding readable content, set `text-base` on it explicitly — do not rely on
inheritance, or it won't track the token.

### Content size

`text-base` is Tailwind's default (16px, line-height 1.5). Until 2026-10-17 the
app overrode it to 14px with text-sm's line-height ratio (1.25 / 0.875) in
`apps/web/app/app.css`, for the public site and the manager alike. That
override is gone: body content is back at 16px, and chrome (nav, captions,
manager grids) stays at `text-sm`.

The convention above is what keeps the lever cheap: should content size ever
need retuning again, override `--text-base` **together with**
`--text-base--line-height` (the line-height is a separate token — changing only
the size leaves the old ratio behind).

### Display face

| Token            | Utility        | Package (plain)                        | App, every theme                                        |
| ---------------- | -------------- | -------------------------------------- | ------------------------------------------------------- |
| `--font-display` | `font-display` | `ui-sans-serif, system-ui, sans-serif` | `"Anton", "Anton Fallback", "Arial Narrow", sans-serif` |

The role is in `@tipprunde/theme`: big numbers, ranks and points. Anton is the
app's own face, whichever theme shows, in `apps/web/app/app.css`, self-hosted via `@fontsource/anton`
and preloaded by the public layout. `Anton Fallback` is Arial Narrow scaled to
Anton's width and line box, so nothing reflows when Anton swaps in.
Anton has one weight (400) — never combine it with `font-semibold`/`font-bold`.
Anton has no tabular figures (its "1" is narrower, and `tabular-nums` does
nothing), so ranks and points go through `<FixedDigits>` from `@tipprunde/ui`,
which boxes each digit at `0.55em`.
Page titles use the `page-title` utility rather than `font-display`, and
`page-title-rule` adds the short rule under a centered title. Both read
variables (`--title-font`, `--title-weight`, `--title-transform`,
`--title-tracking`, `--title-leading`, `--title-rule-display`). The package
sets the system font in bold without a rule; the app sets Anton caps for
every theme, and the poster theme adds the red rule. See
[17-plain-base-theme.md](./decisions/17-plain-base-theme.md).
