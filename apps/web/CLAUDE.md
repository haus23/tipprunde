# CLAUDE.md

## Project description

This is the Haus23 Tipprunde. It is a React Router 8 Framework Mode application. Public routes live at the root, the management UI (championships, players, matches, teams, leagues, results, tips, rulesets) under `/manager`.

It serves **https://next.runde.tips** from the Railway production deployment. The apex **https://runde.tips** still belongs to the legacy stack and moves here at go-live, once the 2002–now history is fully entered — at which point `next.` goes away. So: anything about "production" in here means this app's own deployment, not the site real users are on today.

## Commands

Database commands:
There are currently no commands for managing the database. That happens in another project.
This app reads and writes the DB with drizzle-orm. No drizzle-kit setup here.

## Architecture

**Stack:** React Router 8 (Framework Mode) + React Aria Components + Tailwind CSS 4 + Drizzle ORM + Turso (libSQL/SQLite), served by a custom Node server on Railway — `server.js` owns the `http.Server` in development (Vite middleware mode, HMR) and production alike, `app/handler.server.ts` is the request handling (it starts nothing) and is built with the app

**App directory layout (`app/`):**

- `handler.server.ts` — The app's request handler, run by `../server.js`: React Router's handler plus `trustProxy` and the production error hook. Not a page, not a route; also `handleUpgrade`, the chat's WebSocket (origin checked, then `lib/chat/live.server.ts`)
- `root.tsx` — Document only (html/head, color scheme attribute, last-resort error boundary) + session middleware. No visible chrome.
- `routes.ts` — Programmatic route config (RouteConfig). The folder mirrors the URL tree: `routes/public/*` serves the root, `routes/manager/*` serves `/manager`, and `routes/_resources/*` holds the endpoint routes (no UI, targeted by forms and fetchers)
- An `_` prefix marks a file that is **not a page of its own** — `_layout.tsx`, `_not-found.tsx`, and co-located private components like `spiele/_match-switch.tsx`. Anything without it is a URL you can visit
- `routes/public/_layout.tsx` — The public shell: header, nav, color-scheme toggle, user area; its `ErrorBoundary` renders 404s inside the shell
- `routes/manager/_layout.tsx` — The manager shell: sidebar, mobile nav, championship switcher, role gate + championship middleware
- `lib/` — Server-only utilities (`*.server.ts`): `session`, `db`, `championship` (incl. `getRuleset`), `cookies`, `lock`, `ranking`, `round` (round-rule apply/revert — `applyRoundRule`, called by both the "Abgeschlossen" toggle and anything else that can change what a round rule computes), plus the per-view query modules `archiv`, `spiele`, `spieler`, `extra-questions`. Isomorphic: `context.ts`, `color-scheme.ts`, `utils.ts`. Kept as the one place showing every DB touchpoint — query modules stay here even when a single route uses them; the TOTP flow is not a query module and lives beside `/login`
- `components/` — Only components used from **more than one route folder**. Anything used by a single route (or only by its layout) lives beside it as an `_`-prefixed file; generic primitives with no app/router/domain imports belong in `@tipprunde/ui`
- `routes/` — Route handlers (loaders + actions + UI)

**Authentication:** DB-backed sessions (`sessions` table); the `__auth` cookie is a signed RR `createCookieSessionStorage` cookie carrying _only_ the session id, so sessions stay revocable server-side. `getSessionUser()` in `lib/session.server.ts` resolves the user (any role, or null) and runs as **root middleware** — anonymous is fine for public routes. The `/manager` layout adds the role gate on top: no user → redirect to `/login`, wrong role → 403.

**Route structure:**

Public routes live at the root; the manager sits under `/manager`.

The championship-scoped views below are mounted **twice** from one set of
files — under `/turnier` for the running championship, and under
`/turnier/:slug` for any published one, current or archived alike (see
`05-championship-scope.md`, `11-turnier-routing-homepage.md`,
`14-turnier-tabelle-stadionsenf.md`). Paths are relative to that prefix:

- `/` — The championship's page: its full table, plus the Stadionsenf
  comment beside it (under it on small screens) once one is published
- `/tabelle` — Redirect (301) to `/`, for old links
- `/spiele`, `/spiele/:nr` — Match overview (accordion) and per-match tips
- `/tipps/:playerSlug?` — One player's tips (defaults to self, else rank 1)
- `/verlauf/:playerSlug?` — Rank progression bump chart; the slug only picks
  the highlighted line (see `06-verlauf-bump-chart.md`)
- `/zusatzfragen` — Extra questions and answers
- `/regelwerk` — The championship's ruleset in full

Cross-championship, outside that scope:

- `/` — Homepage: branding + season switcher, the running championship's
  standings and, beside them, its current matches while it runs; once it is
  over its Stadionsenf teaser, or its last matches until one is written; the
  latest from the Nachspielzeit
- `/archiv` — All published championships + all-time table
- `/archiv/spieler/:slug` — One player across all championships (rank, extra
  points, total per championship), linked from the all-time table
- `/nachspielzeit`, `/nachspielzeit/:slug` — Nachspielzeit: occasional
  articles from `content/blog/` (list, detail)
- `/login` — TOTP login (two steps, intent-based action)
- `/konto` — the logged-in player's own account: name, email, logged-in
  devices with "Abmelden" per device and for all others (redirects to `/login`
  without a user)
- `/color-scheme`, `/logout` — action-only, shared by both shells
- `/matchday-tips/:userId` — Resource route for the ranking table's popover
- `/manager/…` — the management UI, see the `manager` block in `routes.ts`

**Database layer** (`app/lib/db.server.ts`):

- Turso LibSQL via `drizzle()`, credentials from env vars
- Imports schema + relations from `@tipprunde/db` package
- Uses Drizzle RQB v2 syntax: object shorthand in `where` with operators (`eq`, `and`, `max`, etc.) — do not use v1 callback form
- No speculative query helpers — write queries inline or in `lib/*.server.ts` only when a concrete use case exists

**Form & mutation pattern:**

- All mutations use `useFetcher()` — no full-page navigation
- Server-side validation via **Valibot** schemas (often derived from drizzle insert schemas)
- Actions return `{ errors: Record<string, string[]> }` on failure or the updated entity on success
- React Router auto-revalidates loaders after successful actions — **except** when the action answers 400 or above (`shouldSkipRevalidation`), which silently leaves the page on a state the session no longer has. An action that wants the loader to re-run answers 200, even when it reports a failure
- RAC's `FieldError` renders nothing unless its field is `isInvalid` — passing it error text as children is not enough. Always set `isInvalid={!!errors?.field?.length}` alongside it

## Code style

- Double quotes in all TypeScript/TSX files (oxfmt formatter — user formats after writing)
- Use `cx()` from `@tipprunde/ui` for merging Tailwind classes; group classes semantically
- All Tailwind default colors are disabled — use only the semantic tokens (`@tipprunde/theme`, the plain theme; the app's own tokens and the poster theme in `app/app.css`). `accent` is for controls (ink), `brand` for decoration only (the red) — never a red control, red next to a control means an error. `border-strong` frames controls, popovers, dialogs and cards; `border-subtle` separates (table rows, section rules). Name the role, not the look: `page-title`, `font-display`, `rounded-sm` — never a theme's own class or a fixed value
- German locale (`de-DE`) is hardcoded via `I18nProvider`; use `formatDate()` / `slugify()` from `app/lib/utils.ts`
- **Never `ORDER BY` a German name in SQL.** SQLite sorts by code point, so every umlaut lands past `Z` (`Österreich` after `Zypern`, `Südafrika` after `SpVgg…`). `COLLATE NOCASE` fixes case, not umlauts. Fetch, then sort in JS with `sortGerman()` from `app/lib/utils.ts` (`Intl.Collator("de-DE")`, DIN 5007-1) — master-data lists are a few hundred rows, the cost is nil
- Middleware is default behaviour in RR8 (the `v8_*` future flags are gone); `context` is a `RouterContextProvider`
- One fetcher per independently-savable row — never share a `useFetcher()` across a list (see `docs/decisions/04-app-merge.md` history and the grid routes)
- Errors that should **render** are thrown from a loader, never from middleware — a `data()` thrown in middleware short-circuits as a raw response body and never reaches an `ErrorBoundary`. `redirect()` from middleware is fine.
- Mount an `ErrorBoundary` on a **child** route, not on the layout whose chrome should survive the error — a layout-level boundary replaces that layout. Public 404s go through `public/_layout.tsx` + the `*` route, manager 404s through `manager/_not-found.tsx` and `manager/championship/_layout.tsx`.

## Environment variables

All of these belong in `apps/web/.env` for local dev — the TOTP login needs the
mail and code settings, not just the DB:

`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `SESSION_SECRET`, `APP_SECRET`,
`RESEND_API_KEY`, `FROM_EMAIL`, `TOTP_EXPIRES_IN`, `TOTP_MAX_ATTEMPTS`,
`SESSION_DURATION_DEFAULT`, `SESSION_DURATION_REMEMBER`

`ALERT_EMAIL` is production-only — `app/handler.server.ts` injects the error hook only
when `NODE_ENV` is `production`, so errors in development go to the console even
with the variable in `.env`.

`CHAT_DATABASE_PATH` — the chat's SQLite file (default `data/chat.db`, ignored).
The chat database uses **Reylo, not Drizzle**: schema and migrations in
`chat/` (`.reylo.yaml`), queries as `.sql` in `app/lib/chat/` with the
generated `queries.server.ts` beside them — never edit that file, run
`pnpm --filter web chat:generate`. `chat:check` and `test:chat` verify it.

In production they are set per Railway environment. The first five are
secrets and never belong in the repo. See `docs/deployment.md`.

## External Documentation (LLM-Ready)

- **React Aria Components**
  - High-level Index: https://react-aria.adobe.com/llms.txt
