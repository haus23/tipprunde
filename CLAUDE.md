# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Monorepo structure

pnpm workspace with one app and shared packages:

- `apps/web` — The whole site: public routes at the root, management UI under
  `/manager` (React Router 8)
- `packages/db` — Drizzle ORM schema + relations (SQLite/Turso)
- `packages/domain` — Domain logic: scoring rules, tip point calculation
- `packages/theme` — Shared Tailwind CSS v4 design tokens: the plain theme (system font, black and white, square corners); the app adds Anton and the red, and keeps the poster theme as a second theme
- `packages/ui` — Generic UI primitives. The package boundary is the point: nothing in here can import app code, the router or domain types

### Application (`apps/web`)

Related agent instructions:
@apps/web/CLAUDE.md

### DB package (`packages/db`)

This package uses the drizzle-orm@1.0 package. So all code querying its schema should use the Drizzle RQB v2 query syntax: object shorthand in `where` with operators (`in`, `gt`, `isNotNull`, etc.) — do not use v1 callback form

### Domain package (`packages/domain`)

Test: `node --experimental-strip-types --test src/scoring.test.ts`

### Theme package (`packages/theme`)

Single export: `@tipprunde/theme` → `src/theme.css`

Consumed in apps via `@import "@tipprunde/theme"` in the app's main CSS file. Contains the full `@theme {}` block (deliberately not `inline`, so apps can override tokens per scope), the `page-title` / `page-title-rule` utilities, `@custom-variant dark`, and `@layer base` styles. It defines every role a theme fills — surfaces, text, `accent` (controls), `brand` (decoration), `border-strong` / `border-subtle`, errors, `font-display`, radii, the title variables — with the plain theme's values. A new theme overrides these variables; it never needs classes of its own. Tokens only one feature uses (the chat bubbles, the leader's gold) stay in the app.

## Browser support

Browser-facing code (`apps/web`, `packages/ui`, `packages/theme`) uses web
platform features that are **Baseline Widely Available**. A newer feature
(Baseline Newly Available, or not yet Baseline) only as progressive
enhancement — the page still works without it — and with a comment saying so.
Tailwind v4's own browser floor (Safari 16.4, Chrome 111, Firefox 128) is
accepted as given. The one feature it needs beyond the rule is `@property`
(Baseline since 2024-07-09, Widely Available from 2027-01) — cascade layers
and `color-mix()` already are.

## Commands (from repo root)

Use pnpm workspace filters instead of `cd`-ing into a package — `--filter web`
matches by directory name:

```bash
pnpm --filter web run dev          # dev server (apps/web)
pnpm --filter web typecheck        # type-check the app
```

The same pattern works for any package script (`build`, `typecheck`, etc.).

## Docs

Shared documentation in `docs/`:

**Reference — kept current as the code changes:**

- `domain.md` — Domain model: championship/round feature flags, ruleset rule IDs, scoring chain
- `theme.md` — Color system: the plain theme in `@tipprunde/theme`, what the app adds, the poster theme (kept, not shown), `accent` = controls vs. `brand` = decoration, `border-strong` vs. `border-subtle`
- `tokens.md` — Design tokens: breakpoints, easing, shadows, border-radius, typography scale
- `deployment.md` — Railway service + environments, environment variables, first-deploy bootstrap
- `web-shell.md` — Public shell: header contents, nav strategy, planned docked/drawer chat panel
- `archiv.md` — Archiv feature: ranking columns on `players`, dashboard entry
- `backlog.md` — Loose ends, grouped by what belongs in one branch (not an issue tracker)

**Decisions (`docs/decisions/`) — dated records of why something is the way it
is. Superseded, never quietly rewritten:**

- `01-chat.md` — In-app chat: separate local SQLite DB, WebSocket transport, own scroll hook instead of virtualization; open to everyone since 4.0.0, read-only without a login (2026-12-08)
- `02-hosting-railway.md` — Single Node service on Railway (live); SQLite+Litestream still the final target, postponed (2026-11-20 update)
- `03-color-scheme.md` — Single-button light/dark switch: stored vs. resolved state, click algorithm
- `04-app-merge.md` — How the TanStack Start app merged into the RR8 app (done 2026-08-09)
- `05-championship-scope.md` — Championship as a URL dimension; Archiv and current season share route files
- `06-verlauf-bump-chart.md` — Punkteverlauf as a bump chart, and the measurement that picked that form
- `07-observability.md` — Auth-event log, error and alert mails; why no Sentry, no IPs, and no rate limit yet
- `08-import.md` — Import JSON schema, why a textarea over file upload, scaling options if payloads outgrow it
- `10-archiv-navigation.md` — the shared season-chrome and Übersicht/Tabelle/Verlauf rahmen, switcher fixes (route shape superseded by 11)
- `11-turnier-routing-homepage.md` — championships only under `/turnier` + `/turnier/:slug`, `/` as a module-based homepage, the Nachspielzeit; nav designs tried and dropped
- `12-public-app-split.md` — Future idea (not decided, not planned): framework-free public site — as a Cloudflare Worker reading published JSON, or beside the app in the same Node server; the app keeps writes and login
- `13-public-poster-theme.md` — cream/ink/red theme (light and dark) + Anton for the public site only; why `@theme` is not `inline`
- `14-turnier-tabelle-stadionsenf.md` — the championship page is its table with the Stadionsenf beside it; tabs Tabelle · Zusatzfragen · Regelwerk · Verlauf; `/tabelle` redirects; homepage shows matches or the Stadionsenf teaser
- `15-player-self-service.md` — planned: players tip themselves until `rounds.starts_at`, trusted players enter results (pending until a manager approves), players see and end their own sessions; the eight-column migration
- `16-poster-theme-everywhere.md` — the poster theme for the manager too; red only as decoration (`brand`), controls, focus and buttons in ink (`accent`), so red next to a control means an error (2026-12-23)
- `17-plain-base-theme.md` — `@tipprunde/theme` becomes a plain theme (system font, maximum contrast, firm borders, square corners) and the poster theme overrides it; roles in the markup, looks in variables, so a further theme needs no classes (2026-12-26)
- `18-plain-as-default.md` — the plain theme is what the app shows, with red as decoration, a near-black night surface, a set-off header and a neutral own row; the poster theme stays in the code (2026-12-28)

## Skills

Two kinds live in `.claude/skills` and `.agents/skills`. Most are installed with
the `skills` CLI, committed, and tracked in `skills-lock.json`. Skills that a
dependency ships in its npm package are linked by pnpm instead: approved under
`permissions` in `pnpm-workspace.yaml` (today `drizzle-kit` → `drizzle`), linked
into `node_modules` on every install, ignored through the `# pnpm` block of each
folder's `.gitignore` — so they follow the installed version and disappear with
the package.

After adding or changing interactive UI elements (buttons, popovers, accordions, hover states, animations), run the `emil-design-eng` skill to review animation and transition quality.

## Release (from repo root):

```bash
# Fix:      1.0.0 -> 1.0.1
pnpx changelogen --noAuthors --release --patch --push
# Feature:  1.0.0 -> 1.1.0
pnpx changelogen --noAuthors --release --minor --push
# Breaking: 1.0.0 -> 2.0.0
pnpx changelogen --noAuthors --release --major --push
```

Release **after** the PR's check is green but **before** merging, on the PR
branch — the release commit rides along and production deploys once instead of
twice. Merge with `--merge`, never `--rebase`: a rebase rewrites the commits,
which would leave the tag pointing at a commit `main` never took.

For a one-off jump to an exact version, `-r` sets it explicitly:

```bash
pnpx changelogen --noAuthors --release -r 1.0.0 --push
```

**What counts as breaking here.** There is no public API, so the test is simply:
_does something that already worked stop working?_

- **Public URLs** — a shared or bookmarked link 404s. Links get passed around
  (see `01-chat.md`), so this is the one most likely to bite someone.
- **Session / cookie format** — everyone is logged out. Happened once already,
  at the app merge (see `04-app-merge.md`).
- **The DB schema, but only when the change is destructive** — dropping or
  renaming a column, changing what an existing one means, a migration that
  existing rows cannot survive.

**Adding to the schema is a feature, not a break.** A new ruleset that needs
new columns or new rule IDs supports something new while everything old keeps
working exactly as before — that is a **minor**. Expect this to be the common
case: the rulesets drive the domain, and they grow by addition.
