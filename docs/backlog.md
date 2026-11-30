# Backlog

Loose ends, grouped by what actually belongs in one branch — same files, same
line of thinking. Not an issue tracker: there is one developer, and the point of
grouping here is to avoid the two things that cost real time, namely two branches
editing the same file and a decision made twice.

Items carry what is **known** and what is **open**. Where a note says "verified",
the claim was checked against the code or the database, not remembered.

**Finished items are removed rather than crossed out.** Whatever reasoning was
worth keeping moved to where the code is: the `docs/decisions/` record, the
`CLAUDE.md` rule, or a comment at the site itself. This file stays short enough
to be read in full.

---

## Archiv

The overview-list scale problem, the switcher, and the three-way navigation
gap around entering the Archiv mid-season are done — route shape, shared
chrome, the Übersicht/Tabelle/Verlauf rahmen, and the switcher's fixed
footer. See
[10-archiv-navigation.md](./decisions/10-archiv-navigation.md) for the why.

One item left, parked for a later feature branch:

### Per-player results view — new

Clicking a player in the all-time table opens their record: one row per
championship with placing and points, a player select on top. Today the table
links championships but not players.

- **The select-on-top shape already exists twice**, at `/tipps/:playerSlug?` and
  `/verlauf/:playerSlug?`. Follow it rather than invent a third. Note those two
  are championship-scoped and therefore mounted twice
  (see [05-championship-scope.md](./decisions/05-championship-scope.md)); this
  one is cross-championship like `/archiv` itself, so it mounts once.
- **The URL question needs a fresh look.** Championships now live under
  `/turnier/:slug`, not under `/archiv` at all (see
  [11-turnier-routing-homepage.md](./decisions/11-turnier-routing-homepage.md)),
  so the old plan of nesting this as `archiv/spieler/:playerSlug?` no longer
  fits — `/archiv` is just the list + Ewige Tabelle now. A top-level
  `/spieler/:playerSlug?`, alongside `/archiv` and `/nachspielzeit`, is the
  natural shape instead; not yet decided.

## Middleware errors render without the shell — found in the Railway outage

Seen on 2026-10-22 on a PR preview whose Turso token had just been rotated
away, so every query failed. `/` showed its error page inside the public
shell (header and nav); `/turnier/tabelle` showed a bare page without either.

Verified in the code: the championship views resolve their championship in a
**middleware** (`resolveChampionship` in
`routes/public/_championship-layout.tsx` and `routes/public/turnier/_layout.tsx`).
An error thrown there skips the layout's `ErrorBoundary` and lands in the
last-resort boundary in `root.tsx`, which has no navigation by design. The
"not found" case already follows the `apps/web/CLAUDE.md` rule (middleware sets
`null`, the loader throws the 404); an **unexpected** error, such as an
unreachable database, still throws inside the middleware.

- **Fix idea:** catch in the middleware, put the error into the context, and
  rethrow it from the layout loader, so it renders in the shell like on `/`.
- **Open:** the child loaders read the championship from the context and run in
  parallel with the layout loader — check which boundary renders when several
  of them fail, and whether they need to tolerate the error marker.
- **Also check** the manager's middlewares (role gate, championship) for the
  same pattern.
- Own branch, not part of an unrelated PR.

## Plakat design features — to think about

The poster theme shipped with palette, Anton and a few details
([13-public-poster-theme.md](./decisions/13-public-poster-theme.md)). What it
left out on purpose is still open, and nothing here is decided yet: lines
(rules, diagonals, thick frames), the logo's sunburst as a motif, stars as
bullets, halftone textures.

- **Where they belong:** show pages — homepage, a season's final table
  (Ehrentafel), login, error pages. Not in tables or forms.
- **How much is enough:** the red rule under the page titles is the only
  such device so far, and the yardstick.
- **Both modes:** anything added has to work in the dark variant too, not
  just on cream.

## Import payload cleanup — noticed in passing, not urgent

Two fields go into every `import.json` unconditionally null, verified against
`import.server.ts` while building the Hinrunde 2006/07 payload:

- **`tips[].points`** — genuinely dead. Grep across `import.server.ts` turns up
  no read of it anywhere; points are always recomputed via `calcTipPoints()`,
  never trusted from the JSON. Required by `tipSchema` (`v.nullable`, not
  `v.optional`) even though the value never matters. Could be dropped from the
  schema entirely — a pure simplification, no behavior change.
- **`matches[].lowestSumBonus`** — not dead, this one really is written straight
  into the DB from the payload. Always `null` by our own convention (the
  "niedrigste Spielsumme verdoppelt" doubling only ever gets applied via the
  round-completion toggle in the manager, never at import time). Could become
  `v.optional()` with a `null` default, so the JSON can omit it instead of
  spelling it out on every match.

Measured on the Hinrunde 2006/07 payload (61 matches, 1159 tips): stripping both
would cut the compact JSON from 120 KB to 103 KB — about 15%. Worth doing if a
later, bigger championship pushes payload size toward the territory
[08-import.md](./decisions/08-import.md) discusses alternatives for; cheaper
than any of those, so it is the first lever to pull, not something to do
speculatively now.

## Blog

Outlined, not built. The prose folder and the frontmatter convention exist at
`apps/web/content/`, so the writing can start; the rendering side is still
open, along with the decision record slot `docs/decisions/09-blog.md`. The
README in that folder carries the dependency and build-vs-SSR analysis.

## Chat

The UI is on `main` behind the `CHAT` flag (v3.13.0), and the dev server runs
on the custom server (2026-11-29). Next: the chat database (Reylo pilot) and
the WebSocket transport. See [decisions/01-chat.md](./decisions/01-chat.md);
the reasoning is there in full and is not repeated here.

## Apex move as go-live

Once the history is complete, `runde.tips` leaves the legacy stack and `next.`
goes away.

---

## Suggested order

1. **Legacy imports** — running, championship by championship. Tracked outside
   the repo, not here.
2. **Archiv** — navigation and the wins column done; the per-player view
   remains, on a later feature branch.
3. **Chat** — last of the features, and knowingly.
4. **Apex move** — when the history is in.

The **middleware error fix**, the **Plakat design features**, the **import
payload cleanup** and the **blog** are not in this order: the middleware fix is
small and can go in any quiet moment, the design features move when there is
appetite for them, the payload cleanup only becomes worth doing if payload
size ever actually bites, and the blog moves whenever there is something
written.
