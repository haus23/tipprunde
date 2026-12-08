# In-App Chat — Plan

**Status: open to everyone since 4.0.0 (2026-12-08) — the `CHAT` flag is gone.**
This doc records the architecture decisions and reasoning from the 2026-07
discussion so the feature can start without re-deriving them. The dated
updates below take precedence over the original text further down, which is
kept as it was.

> **Update 2026-11-26: where things stand before the first line of chat code.**
>
> - **Built so far:** the UI only, on mocked data — header toggle with unread
>   badge, an overlay drawer on phones and a docked column from 1360px,
>   transcript, composer (`apps/web/app/routes/public/_chat/`). No server, no
>   database. Layout details in [web-shell.md](../web-shell.md).
> - **Feature flag `CHAT`**, read in `lib/chat.server.ts`: unset → off,
>   `admins` → admins only, `on` → every logged-in player. It lets the work in
>   progress land on `main` piece by piece — no long-lived chat branch beside
>   the rule changes — and be tried on a real phone in production without
>   anyone else seeing it. Chat PRs get no release commit while it is behind
>   the flag; switching it to `on` is the **major release** the chat was
>   always going to be. The flag goes away after that.
> - **Storage is settled: a second, local SQLite database with Litestream from
>   the start** — never Turso. That makes the chat the first practical step
>   towards hosting step 3 (see [02-hosting-railway.md](./02-hosting-railway.md)).
>   The "Storage" section below still describes a Turso phase; it no longer
>   applies.
> - **The transport is WebSockets** (decided 2026-08-20, below). The polling
>   v1, the transport table and the Durable Objects contingency in
>   "Transport" are history. What is _not_ history: moving `pnpm dev` onto the
>   custom server ("Consequence … the dev server has to move too") — that is
>   the prerequisite for the transport work, not for the UI.
> - **No TanStack Virtual, no virtualization at all** — reversing "Message
>   list UI" below. A friend group with a paged history never has more than a
>   few hundred messages in the DOM, so virtualization would only bring its
>   costs: measured row heights, and messages a screen reader or Ctrl+F cannot
>   see because they are not rendered. TanStack Virtual also covers only the
>   windowing; the behaviour a chat needs (follow the end only while there,
>   prepend history without the view jumping, a "to the latest" button) would
>   still be ours to write. That behaviour is now a hook of its own,
>   `use-stick-to-bottom.ts`, on `ResizeObserver` and `IntersectionObserver`,
>   correcting scroll by hand (`overflow-anchor: none`: Safari has no native
>   scroll anchoring). Two libraries were looked at and passed over for now:
>   - `@shadcn/react` (Message Scroller) — exactly this behaviour, headless,
>     no virtualization either; but 0.x (0.3.1).
>   - `@ui-sdk/core` (Vercel Labs) — `createStickToBottom` is the same
>     behaviour, framework-agnostic on a DOM element; but a two-week-old beta
>     (0.1.0-beta.17) in a 6 MB package of which we would use one function.
>     It is the drop-in replacement if our hook ever fails on a device —
>     both attach to the same scroll element.
>
>   React Aria offers nothing for this; its `Virtualizer` only virtualizes.
>
> - **Open questions answered:** one global room. Senders are shown **by name
>   only**: most players go by a first name, some with a suffix to tell them
>   apart, so initials would collide all over. The unread badge is in from the
>   start, and so is a "Neu" line at the first unread message.
> - **Read means seen while present:** the chat on screen _and_ the tab
>   visible _and_ the window focused (`visibilitychange` plus window
>   `focus`/`blur`, the signals TanStack Query refetches on). A tab visible
>   but behind another app counts as away, as in Slack or Discord. Coming
>   back counts as opening: the "Neu" line moves to the first message not
>   seen since — which is what makes it work docked, where the chat never
>   reopens. Notifications (push/mail) stay out. Retention and moderation stay
>   open until the storage work.

> **The hosting premise below has already changed (2026-08-20).** It was written
> while the app ran on CF Workers with Railway as a future step. Railway is the
> host now, so wherever this doc phases something as "now (CF Workers)" versus
> "later (Railway)", the later column is simply the present — the CF-Workers
> phase never has to be built. What has _not_ changed is the storage decision:
> a separate database, not a second schema in the domain DB.
>
> **Decided 2026-08-20: skip the polling phase, go realtime directly.**
> Railway bills resources, not requests or connections
> ([pricing](https://docs.railway.com/reference/pricing): $10/GB-month memory,
> $20/vCPU-month, $0.05/GB egress), so at a handful of users neither option
> registers against the $5 credit. Cost is simply not the deciding factor here;
> polling's real cost is querying the database around the clock for nothing.
>
> **And the transport is WebSockets, not SSE** — reversing the preference
> stated below, which assumed SSE was the lower-effort path. On Railway it is
> not ([SSE vs WebSockets](https://docs.railway.com/guides/sse-vs-websockets)):
> SSE rides on a normal HTTP response and inherits the request limits — closed
> after **5 minutes without data**, capped at **15 minutes** even with
> heartbeats — so it would need heartbeat comment lines _and_ reconnect-on-cap
> handling. **WebSockets are exempt from those timeouts and may stay open
> indefinitely, idle included.** The one argument for SSE was avoiding custom
> server glue, and that server (`server/app.ts`) already exists from the
> Railway move. The client still needs reconnect logic either way, because
> deploys drop connections.
>
> Unchanged either way: **Railway app sleeping must stay off.**

> **Update 2026-11-29: the chat database, and who wrote what.**
>
> - **The chat database is a Reylo pilot, not Drizzle.** It is new, small
>   (one table to start), and deliberately apart from the domain database —
>   the place to try a SQL-first approach, and to learn from it, without
>   touching anything that exists. [Reylo](https://reylo.dev/): queries in
>   `.sql` files, parameter and row types inferred from a live dev database,
>   the schema as `schema.sql`, migrations as plain SQL (`reylo migrate`);
>   SQLite and libSQL are supported. **Codegen mode** (`reylo generate
>   typescript`, one committed `.ts` file, regenerated when a query or the
>   schema changes) — no TypeScript 7.1 beta, no content mapper, no live
>   database at type-check time, and editors that do not hand `.sql` files
>   to the TS server (Zed) keep working. A schema that settles after the
>   build phase suits codegen for good. The domain database stays on Drizzle;
>   whether it ever follows is a question for after the pilot. Not checked
>   yet: licence and maintainer (Reylo was at v0.9, its first releases a week
>   old) — look at the `reylosql` repository before adopting.
> - **A message stores the `userId` only**, a plain value — the "no
>   cross-DB foreign key" below, made concrete. Everything shown about a
>   sender comes from the domain database: the server loads `id → { name,
>   slug }` (the `users` table is a few dozen rows — load them all), joins it
>   onto messages server-side, keeps it in memory for the WebSocket
>   broadcasts (the name goes along with each new message), and reloads it
>   when a name changes (manager, `/konto`). Only what the chat shows: no
>   e-mails, sessions or other users' roles in chat payloads. **Names are not
>   copied into messages:** players are never deleted, only inactive, and
>   renames happen (a suffix added when a second "Kay" joins) — the history
>   should show today's name. Your own user comes from the session.

> **Update 2026-12-08, last: the chat opens (4.0.0).** The flag is gone; the
> code fixes what `public` was: everyone reads — readers without a login
> read-only, as the invitation decided on 2026-12-05 — and logged-in
> players write. `chatAccess` is gone with it; `canWriteChat(user)` is
> simply "logged in". `/chat` and the WebSocket take everyone (the socket
> keeps the origin check, no longer looks at the session); sending and the
> read state want a session, as before. The production chat is emptied
> with `pnpm chat:clear --yes` right before the merge, so it opens without
> the test messages. A `CHAT` variable left in an environment does nothing.

> **Update 2026-12-08: the flag stages, hiding, and reading without a login
> (the UI step).** Still behind the flag; built as decided on 2026-12-05.
>
> - **Flag stages** in `lib/chat.server.ts`: unset, `admins`, `users`,
>   `public`. `chatAccess(user)` says `read` or `write` (or null); reading
>   `/chat` and the WebSocket take `read`, sending and the read state take
>   `write` — a session — on the server, not just in the UI. `on` is gone
>   rather than kept as an alias: no environment uses it.
> - **Hiding the column:** the header's 💬 on wide screens, the choice in the
>   `__chat-dock` cookie (`lib/chat/dock.ts`) — written by the browser, read
>   by the public layout's loader so the server render places the column.
>   No cookie: shown with a login, hidden without one. Details in
>   [web-shell.md](../web-shell.md).
> - **Changed the same evening — hidden by default:** no cookie now means
>   hidden for everyone, logged in or not; only opening the column writes
>   `shown`. Asked for by the user once the column was live: the chat stays
>   one click away, the page keeps its full width until someone wants the
>   chat. A choice already stored keeps winning.
> - **Without a login** (`public`): the same shell, store and panel, with
>   "Zum Mitschreiben anmelden" (back to the same page after the login) in
>   place of the composer. The read state lives in `localStorage`
>   (`chat:lastReadId`); the server sends none (`ChatSummary.lastReadId` is
>   null). The provider is keyed by the user or "reader", so logging in or
>   out starts afresh.
> - **Decided here — a first-time reader's badge:** someone without a login
>   and without a stored read state starts at the newest message, so the
>   badge counts what arrives from then on rather than the whole history.
>   A full badge on the first visit would be noise, not an invitation. The
>   same holds with a login: an account without a `read_state` row gets one
>   on its first page, set to the newest message (`getChatSummary`) — found
>   in the PR environment, where logging in after reading anonymously showed
>   the whole history as unread.
> - Checked locally with `CHAT=public`, without and with a login: hiding and
>   showing on wide screens survives a reload, the badge counts from
>   `localStorage`, the "Neu" line stands, sending and the read state answer
>   404 without a session, the drawer works at 320px.

> **Update 2026-12-07, last: the chat database is kept (step 4).** Production
> gets a Railway volume for the file and Litestream backs it up to Cloudflare
> R2; the previews keep neither.
>
> - **A Dockerfile replaces Railpack:** node plus the Litestream binary, as
>   planned in [02-hosting-railway.md](./02-hosting-railway.md) — the same
>   image the domain database's move will need. No config file: Railway
>   builds with a `Dockerfile` at the root whenever it finds one, and its
>   `railway.json` is deprecated (cut off 2027-01-01).
> - **`apps/web/scripts/start.sh` decides at start:** it migrates the chat
>   database (`scripts/chat-migrate.ts`), then runs the server — under
>   `litestream replicate -exec` only when `LITESTREAM_BUCKET` is set **and**
>   Railway names the environment `production`, after a `restore
>   -if-db-not-exists -if-replica-exists` that brings a lost volume back.
>   The environment check is the guard against a preview that inherited the
>   variables writing its empty database over production's backup.
> - **PR previews: no volume, no Litestream, every deploy starts with an empty
>   chat.** Decided on purpose: every migration runs fresh in a preview, and
>   nothing outlives the PR. Railway's docs do not say whether a PR
>   environment would copy a volume of its base, so `pr-base` has none.
> - **Emptying the chat** before it opens to everyone: `pnpm chat:clear`
>   (`scripts/chat-clear.ts`) in the container via `railway ssh` — shows the
>   counts, deletes with `--yes`. A plain `delete`, so Litestream replicates
>   it; `sqlite_sequence` stays, ids carry on. Deleting the file instead would
>   need a restart and leave Litestream's replica behind.
> - **The price:** a few seconds' downtime per production deploy, since only
>   one deployment may mount the volume at a time (Railway's docs, even with a
>   healthcheck).
> - **Live since 2026-12-08, checked end to end:** in production Litestream
>   starts, replicates to the `tipprunde-chat` bucket and takes the server
>   down with it on a redeploy; a message survived the redeploy (about three
>   seconds offline); `litestream restore` from R2 into a local file gave it
>   back, `integrity_check` ok. Production went over in three deploys, so no
>   build ever ran without its commands: volume and variables first, then the
>   merge, then the Build and Start Commands cleared.

> **Update 2026-12-07, later: the data moves to the shell (step 3b).** The
> open point from step 3 — on a phone the badge was not live until the chat
> had been opened, because the socket lived in the panel — is settled.
>
> - **`ChatProvider`** (`routes/public/_chat/store.tsx`), rendered by the
>   public shell for every user the chat is on for, keyed by the user: the
>   WebSocket, the messages (first page loaded at once), the read state with
>   its sync and beacon, loading older pages, sending, and `unread`. The
>   header's badge and the panel both read it (`useChat()`); the panel's
>   `onUnreadChange` plumbing is gone.
> - **The panel stays the one chat component**, still loaded lazily, now only
>   the view: draft, scrolling, the "Neu" line, and marking as read what was
>   on screen. Only the data layer moved up — what the shell must hold from
>   the first page view is the connection and the count, not the rendering.
> - **Logging out closes the socket**: without a user the shell renders no
>   provider, and unmounting it closes the connection. (Step 3's note said a
>   socket outlives a logout — imprecise: that holds only for a session ended
>   on another device, until this one's next page load or reconnect.)
> - Checked at phone width with the panel never opened: the badge counted a
>   message from another player live; opening showed the transcript at once,
>   the "Neu" line in place.
> - **Decided for the `public` stage:** readers without a login connect too,
>   right as the page loads, whether they come back or come for the first
>   time. A returning reader's badge counts from their read state in
>   `localStorage`; for a new one the badge is an invitation to open the chat
>   or log in — how it counts then is decided with that step. Nearly every
>   visitor belongs to the Tipprunde, so the connection is worth it for all.

> **Update 2026-12-07: live (step 3).** New messages reach every open chat
> over a WebSocket. Still behind the flag.
>
> - **One way only.** The socket carries new messages from the server;
>   sending and the read state stay `POST /chat`, with its checks.
> - **`ws`** on the upgrade `server.js` owns (`/chat/socket`; in development
>   Vite's HMR socket shares the server and handles its own upgrades).
>   `handleUpgrade` in `app/handler.server.ts` checks the **origin** — a
>   WebSocket is not bound by the same-origin policy and a handshake carries
>   cookies, so another site could otherwise open one in a player's name —
>   and then the **session**, the same gate as `/chat` (403 / 401).
> - **`lib/chat/live.server.ts`** keeps the sockets (on `globalThis`, so they
>   survive Vite re-evaluating the module in development), pushes each new
>   message to all of them, and pings every 30 s to drop connections lost
>   without a close frame.
> - **Names in memory**, the whole `users` table, fetched again after five
>   minutes or when a message names someone unknown: a rename shows within
>   that time.
> - **The panel** connects once the first page is in; a message that leaves a
>   gap, and every reconnect (backing off to 30 s), fetch what is missing.
>   Opening the chat, coming back to it and each message sent still ask for
>   what is new — the safety net for a socket that was down. Checked: a
>   message posted past the panel arrives live with no fetch of its own; a
>   message written while the server was down arrives four seconds after it
>   came back.
> - **Open:** the panel, and so the socket, only exists once the chat was
>   first opened (or docked). On a phone the header badge is therefore not
>   live until then. A socket that outlives a logout keeps receiving what
>   the player could read anyway; the next page load closes it.

> **Update 2026-12-06: the chat talks to its database (step 2).** The mock is
> gone; still behind the flag, still without live updates.
>
> - **`/chat`** (`routes/_resources/chat.tsx`), only for those the flag lets
>   in (404 otherwise): `GET ?limit=` the latest page, `?before=` the page
>   before a message, `?after=` what is new; `POST intent=send` (answers with
>   everything after the sender's last known message, theirs included) and
>   `intent=read`. `X-Robots-Tag: noindex`, `Cache-Control: no-store`. Resource
>   routes skip React Router's CSRF check; the `SameSite=Lax` session cookie
>   keeps cross-site posts out instead.
> - **Plain `fetch()`, not fetchers:** a fetcher's action revalidates every
>   loader of the page — on every message sent.
> - **Not live yet:** new messages come when the chat opens, when the reader
>   comes back to it, and with each message they send. WebSockets are step 3.
> - **Names** come from the domain database per call (the whole `users`
>   table, a few dozen rows); step 3 keeps them in memory.
> - **The shell's summary** (`getChatSummary`, in the public layout's loader)
>   reads `read_state` and counts unread on every page — a local SQLite read.
>   The first page loads at least every unread message, so the badge, the
>   count and the "Neu" line agree.
> - **Read state** goes to the server a second after scrolling settles, and
>   by `navigator.sendBeacon` when the page is left or hidden — otherwise
>   leaving right after reading lost the last second (seen in testing).
> - **Found with real data, missed by the mock:** with many unread the chat
>   is to open at the "Neu" line, but ended at the bottom. The line was
>   placed before the freshly loaded page had been scrolled to its end, so it
>   looked visible; the scroll hook then pulled the view down. The jump now
>   reads where the line sits in the list, not in the view, and
>   `scrollToAndRelease()` stops following the end at once.

> **Update 2026-12-05: the chat database built, and who sees the chat.**
>
> - **The data layer exists** (step 1 of four: data layer, wiring without live
>   updates, WebSockets, production). Reylo 0.10 — MIT, Colin McDonnell
>   (`colinhacks`) its author and only maintainer, checked on GitHub and npm.
>   - `apps/web/.reylo.yaml`: `direct_url: sqlite:${CHAT_DATABASE_PATH:-./data/chat.db}`,
>     `dir: chat` — `chat/schema.sql`, `chat/migrations/`, `chat/reylo.lock`
>     (the migrations' order and `schema.sql`'s checksum, which deploys rely
>     on), and Reylo's git-ignored `.cache/`. The database file lives in `apps/web/data/`,
>     ignored.
>   - Two `STRICT` tables: `messages` (`id` autoincrement — cursor and
>     read bound, never reused — `user_id`, `body` 1–2000 chars,
>     `created_at` ISO 8601 UTC) and `read_state` (`user_id`, `last_read_id`).
>     No `deleted_at` until moderation is decided: adding a column later is a
>     harmless `alter table`.
>   - Queries as `.sql` beside their generated module in `app/lib/chat/`;
>     `pnpm --filter web chat:generate` writes `queries.server.ts`, and
>     `chat:check` fails when it is out of date, and runs `reylo lint`, which
>     fails on a filter or join no index serves. **Codegen runs on TypeScript
>     7.0** — no 7.1 needed, checked. The generated file is excluded from
>     oxfmt, or every regeneration would differ from the commit.
>   - Driver `node:sqlite`, built into Node: no native dependency.
>     `openChatDb()` (`lib/chat/db.server.ts`) sets WAL and a busy timeout and
>     runs the migrations through Reylo's `migrate(db)` on every open — a fresh
>     file gets its tables before the first query.
>   - `pnpm --filter web test:chat` runs the queries against an in-memory
>     database migrated the same way.
> - **Agent skills:** Reylo's `reylo` and `reylo-migrate`, installed with the
>   `skills` CLI (not in the npm package). skills.sh's Snyk audit rates both
>   "high"; the findings are generic patterns (an agent reading `.reylo.yaml`,
>   which could hold a password in its URL — ours holds none; a mention of
>   `npx skills add`; destructive commands described), Gen and Socket rate
>   them safe, and both were read before committing.
> - **Until production has a volume, the chat database starts empty after
>   every deploy and every restart**: a Railway container's filesystem is
>   not kept. Harmless behind `CHAT=admins`; settled before anyone else
>   writes (step 4): a Railway volume holds the file — at the price of a few
>   seconds' downtime per deploy, since a volume attaches to one instance at a
>   time — and Litestream backs it up.
> - **Readers without a login see the chat, read-only — as the very last
>   step.** Several players only read, or log in and out again; they should
>   see what is said. The players know the chat is public (they chatted the
>   same way in the old PHP app until 2020). Opening it up is also the
>   invitation to everyone to log in, so it comes last of all. Without a
>   login: no composer but a "Zum Mitschreiben anmelden" link; reading,
>   history, docking and the drawer work the same. The server allows history
>   and, later, the socket without a session; sending checks the session on
>   the server, not just in the UI. History stays out of the server-rendered
>   HTML and the endpoints get `noindex`.
> - **The flag grows a stage** instead of `on` changing its meaning: unset
>   (nobody), `admins`, `users` (logged-in players read and write), `public`
>   (everyone reads, logged-in players write). Built today: unset, `admins`,
>   `on` — `on` becomes `users` with the UI step below. Which of `users` and
>   `public` carries 4.0.0 is decided then.
> - **Hiding the chat on wide screens, and remembering it** (not built yet):
>   - The header's 💬 button stays on every width and toggles: the drawer on
>     phones, the docked column on desktops. Hidden, the column gives its
>     24rem back and the page centres as without the chat; the badge shows
>     what arrives meanwhile. No ✕ in the column that brings back a hidden
>     button, no handle on the edge.
>   - **Visibility in a cookie**, the color-scheme pattern: the server must
>     know whether to reserve the column, or the layout jumps after hydration
>     — `localStorage` would cause exactly that on every page load. No
>     cookie: shown with a login, hidden without one. With a cookie, its
>     value wins either way.
>   - **Read state where it can live:** logged in, `read_state` on the server
>     (every device); without a login, `localStorage` (this device). Neither
>     needs the server render — the panel only loads in the browser.

Chat lands in the single RR8 app (`apps/web`) — the merge that made it single
is done ([04-app-merge.md](./04-app-merge.md)). The shell/layout side (docked rail vs.
drawer, keep-mounted constraint) is specced in
[web-shell.md](../web-shell.md); this doc covers storage, transport, and the
message UI.

## Requirements & constraints

- **In-app.** A link-out to Discord/Telegram was considered and explicitly
  rejected — chat must live inside the app.
- **Message archive must not live in the main domain DB.** Satisfied via
  separation (a second database), not externalization.
- **No paid service.** Chat-SaaS SDKs (Stream, Sendbird) have free tiers but were
  rejected: real integration work (auth bridging, vendor SDK/UI) plus an external
  dependency, for a feature whose scale doesn't need them.
- **Audience is ~10–20 logged-in players.** This forgives nearly every hard
  problem real chat products have (fan-out, presence at scale, message search).
  Simple choices are correct choices here.
- **Auth is already solved.** Reuse the `__auth` session; chat is for logged-in
  users. No anonymous mode.

## Architecture: three independent layers

Storage, transport, and UI are deliberately decoupled so each can evolve without
touching the others — in particular, the transport upgrades with the hosting
migration (CF Workers → Railway) while storage and UI stay untouched.

## Storage

A **separate database** from the domain DB, phased with hosting:

- **Now (CF Workers dev):** a second Turso database. Works unchanged with the
  existing `drizzle-orm/libsql/web` setup; chat gets its own connection with its
  own env vars (`CHAT_DATABASE_URL` / `CHAT_AUTH_TOKEN` or similar).
- **Later (Railway):** a second SQLite instance — sqld, or a plain file with
  Litestream backup (the earlier self-hosting backup thinking transfers
  directly). Same drizzle schema, different connection string.

Schema sketch (single table is enough to start):

```
chatMessages
  id         integer pk autoincrement
  userId     integer         -- references users.id *by value*; no FK across DBs
  body       text
  createdAt  text (ISO)
  deletedAt  text | null     -- soft delete, if moderation is ever needed
```

Notes:

- **No cross-DB foreign key** — `userId` is a plain value; user names resolve at
  render time from the session/domain data already loaded in the app.
- **Cursor pagination by `id`** (autoincrement doubles as the cursor) for the
  history query; newest page first, older pages prepended.
- The chat schema does **not** go into `packages/db` (domain). It lives
  app-local in `apps/web` — with one app there is no second consumer that would
  justify a package.

## Transport (the phased part)

The constraint is the **host**, not the framework: Cloudflare Workers has no
plain long-lived WebSocket without Durable Objects. That shapes the phases:

| Option                      | Works on CF Workers (today)                                        | Works on Railway                                           | Effort |
| --------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- | ------ |
| Polling (`refetchInterval`) | ✅                                                                 | ✅                                                         | none   |
| SSE stream                  | ⚠️ stream works, but fan-out needs DO or DB-poll inside the stream | ✅ easy                                                    | low    |
| WebSockets                  | ❌ needs Durable Objects                                           | ✅ `ws` attached via custom Node entry (~30 lines of glue) | medium |

- **v1 — polling.** A 3–5s poll on the messages query; sending is a plain action
  that inserts and lets RR revalidate. At this user count polling is
  indistinguishable from realtime, needs zero new infrastructure, and ships on
  the current CF hosting. This is the one place the merge left the door open for
  TanStack Query to re-enter surgically (`refetchInterval`) — see the data
  strategy decision in [04-app-merge.md](./04-app-merge.md); a bare `setInterval` +
  `fetcher.load()` may well be enough.
- **v2 — after Railway.** Swap polling for SSE (preferred: chat clients mostly
  _receive_; no custom server glue, proxy-friendly) or WebSockets (needs a
  custom Node entry beside RR8's request handler). This is a transport-layer
  change only.
- **Contingency if Railway slips:** Durable Objects with WebSocket hibernation +
  built-in DO SQLite storage is Cloudflare's canonical chat pattern and would
  provide "WebSockets + a second SQLite" on current hosting (the app's custom
  `workers/app.ts` shows the pattern for exporting extra classes beside the
  app). Rejected as the default because it is CF-proprietary and prod is heading
  to Railway — only revisit if that changes.

### Consequence (noted 2026-09-08): the dev server has to move too

> **Done 2026-11-29**, as planned below with one correction: React Router 8
> takes the SSR input from `environments.ssr.build.rollupOptions.input` in
> `vite.config.ts` — a top-level `build.rollupOptions.input`, as the
> custom-server templates still have it, is silently overridden and the build
> ships without the server. `apps/web/server.js` owns the `http.Server` in
> both modes (Vite's HMR socket shares it), `server/app.ts` (renamed to
> `app/handler.server.ts` the same day — it starts no server) exports the
> request listener, `pnpm dev` runs `NODE_ENV=development node --env-file=.env
> --conditions development server.js`, `pnpm start` sets `NODE_ENV=production`
> itself rather than trusting the host to. The error report now names the user
> (see [07-observability.md](./07-observability.md)); alert mails stay
> production-only by choice.

WebSockets need the raw `http.Server` to handle `upgrade`. In production
`server/app.ts` already owns it. **In development nothing does** — `pnpm dev`
runs `react-router dev`, which brings its own Vite server, and `server/app.ts`
is never loaded. A chat cannot be developed locally with a socket that only
exists in production, so the custom server has to serve dev as well before this
work can start.

That is the documented path
([Running a Custom Server in Development](https://reactrouter.com/api/other-api/adapter#migrating-from-the-react-router-app-server)),
and it is a restructure, not a flag:

- `server/app.ts` stops importing the build by path (`../dist/server/index.js`,
  which does not exist in dev) and imports `virtual:react-router/server-build`
  instead. That makes it part of the Vite SSR build — an input in
  `vite.config.ts` — rather than a file Node reads directly with type stripping.
- A thin outer `server.js`, plain JS and outside the build, boots Vite in
  middleware mode for dev and the built server for production. `--conditions
  development` goes in the dev script.
- In dev the build must be loaded **per request**, or HMR never takes effect.
  `createRequestHandler` accepts a function for exactly this and re-derives on
  each call, so the `handleError` injection (see
  [07-observability.md](./07-observability.md)) moves inside that function
  unchanged.

**No Express.** The doc's example uses it, but Vite's middleware is
Connect-style `(req, res, next)` — the same shape as the `compression` and
`sirv` handlers `server/app.ts` already chains by hand.

Two things this fixes in passing, both from the observability work:

- `handleError` and `trustProxy` would finally run in development. (Not that
  `trustProxy` becomes testable — nothing sends `X-Forwarded-*` locally either
  way.)
- The report should regain the **user**. It cannot carry one today because
  `app/lib/context.ts` exists twice — once inside the SSR bundle, once in the
  raw-Node `server/app.ts` — so `context.get(userContext)` never matches. One
  Rollup graph means one instance. Expected, not yet measured.

## Message list UI

TanStack Virtual shipped first-class chat support
([blog post](https://tanstack.com/blog/tanstack-virtual-chat)) — it covers
exactly the previously-fiddly rendering layer, and _only_ that (explicitly
headless; no transport/storage opinions):

- `anchorTo: 'end'` — end-anchored virtualization; the bottom is the stable
  visual point, so prepending older history pages doesn't shift the viewport.
- `followOnAppend` — stay pinned to newest messages _only_ when already at the
  bottom; reading history is never interrupted by incoming messages.
- **Stable keys via `getItemKey` with message ids** — index keys break
  prepending. The autoincrement `id` serves.

Shell integration per [web-shell.md](../web-shell.md): docked ~340px rail ≥ `lg`,
drawer overlay below; the chat component stays **always mounted** (draft text,
scroll position, and — in v2 — the live connection survive dock/undock).

## Phasing summary

1. **v1 (can ship on CF, before Railway):** second Turso DB + drizzle schema,
   loader for cursor-paginated history and an action for send, polling,
   TanStack Virtual end-anchored list, shell integration per web-shell.md.
2. **v2 (after Railway):** transport swap to SSE/WS. Nothing else changes.

## Open questions

- **Room model:** one global room, or per-championship rooms? (Start global —
  it's one friend group; the schema gains a `roomId`/`championshipId` column
  only if ever needed.)
- **Retention/moderation:** keep forever? Manager-role soft delete via
  `deletedAt`?
- **Unread indicator** on the drawer toggle (badge) — v1 nicety or later?
- **Notifications** (push/mail) — explicitly out of scope for v1/v2.
