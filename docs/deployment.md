# Deployment

The app runs as a **single Node service on Railway** (`tipprunde`), serving the
custom server: `apps/web/server.js` owns the HTTP server (gzip, static assets,
then the app), `apps/web/app/handler.server.ts` is the app's request handling, built
into `dist/server` with the rest. The same `server.js` serves development
through Vite's middleware mode. The Cloudflare Workers deployment it
used to have is gone — `@cloudflare/vite-plugin` and `wrangler.jsonc` were
removed with the Node build target, so `main` can no longer produce a Worker at
all. Background and the steps that got here: [02-hosting-railway.md](./decisions/02-hosting-railway.md).

## Railway service

| Setting        | Value                    | Why                                                |
| -------------- | ------------------------ | -------------------------------------------------- |
| Root Directory | repo root                | pnpm workspace resolution needs it, not `apps/web` |
| Builder        | Dockerfile               | Railway picks it up from `Dockerfile` at the root  |
| Build Command  | — (empty)                | the Dockerfile builds                              |
| Start Command  | — (empty)                | would override the image's `scripts/start.sh`      |
| Volume         | production only, `/data` | the chat database, see below                       |

The image (`Dockerfile`) is node plus the Litestream binary. Its start,
`apps/web/scripts/start.sh`, migrates the chat database and then runs
`node server.js` — under Litestream in production only, see
[Chat database](#chat-database).

The image sets `NODE_ENV=production` (`ENV` in the Dockerfile), and so does
`pnpm start` for a local run: the server, React and the draft filter of the
Nachspielzeit all branch on it. Railway sets it too at runtime — measured
2026-11-29 with a probe PR; the docs do not say so — so the image does not lean
on undocumented host behaviour. The build does not need it: `vite build` runs
in production mode either way.

Railway injects its own `PORT`; `server.js` uses whatever it is given, so a
manually set `PORT` variable in the dashboard is dead weight rather than a bug
if you find the container listening elsewhere than you expected.

### Environments

- **production** — deploys from `main`, and serves **https://next.runde.tips**.
  The apex `runde.tips` still belongs to the legacy stack and joins this
  service at go-live, after which `next.` is dropped.
- **pr-base** — the template PR Environments are cloned from. Its variables
  point at the dev database, so a preview never touches the real one.
- **tipprunde-pr-N** — created per pull request, deleted when it closes.

PR Environments copy the base environment's variables at creation. If a base
variable changes while a PR is open, that PR keeps the old value until it is
synced — worth remembering when rotating a token.

## Environment variables

One app, one set of variables. Locally they live in `apps/web/.env`; on Railway
they are set per environment in the dashboard. Railway makes no secret/var
distinction, but the split still matters for where a value may be written down:

### Secrets — never in the repo

| Variable             | Description                                    |
| -------------------- | ---------------------------------------------- |
| `TURSO_DATABASE_URL` | Turso database URL (`libsql://...`)            |
| `TURSO_AUTH_TOKEN`   | Turso auth token                               |
| `SESSION_SECRET`     | Signing key for the `__auth` session cookie    |
| `APP_SECRET`         | HMAC key for TOTP login codes                  |
| `RESEND_API_KEY`     | Resend API key for sending the login code mail |

### Plain values

| Variable                    | Default            | Description                        |
| --------------------------- | ------------------ | ---------------------------------- |
| `TOTP_EXPIRES_IN`           | `600`              | Login code lifetime, seconds       |
| `TOTP_MAX_ATTEMPTS`         | `3`                | Attempts before a code is burned   |
| `SESSION_DURATION_DEFAULT`  | `86400`            | Session lifetime, seconds          |
| `SESSION_DURATION_REMEMBER` | `2592000`          | Lifetime with "angemeldet bleiben" |
| `FROM_EMAIL`                | `hallo@runde.tips` | Sender of the login code mail      |
| `ALERT_EMAIL`               | —                  | Where server errors are mailed     |
| `CHAT_DATABASE_PATH`        | `data/chat.db`     | The chat's SQLite file             |

The login flow needs all of them, not just the database pair: without
`RESEND_API_KEY` or `APP_SECRET` nobody can get a code, and the failure looks
like a mail problem rather than a missing variable.

`ALERT_EMAIL` has no default on purpose — a wrong guess would send reports into
a mailbox nobody reads, which is worse than none. Unset, errors are logged and
no mail goes out. It is only read by the custom server, so it does nothing in
local development.

`CHAT`, the chat's rollout flag, is gone since 4.0.0 (see
`decisions/01-chat.md`): the chat is on for everyone, read-only without a
login. A leftover variable in an environment does nothing and can be deleted.

`CHAT_DATABASE_PATH` is where the chat's SQLite file lives, relative to
`apps/web` or absolute. Production sets it to the volume, `/data/chat.db`;
everywhere else it stays unset — see [Chat database](#chat-database).

### Litestream — production only

| Variable                       | Description                                          |
| ------------------------------ | ---------------------------------------------------- |
| `LITESTREAM_BUCKET`            | R2 bucket of the backup; set, it turns Litestream on |
| `LITESTREAM_ENDPOINT`          | `https://<account id>.r2.cloudflarestorage.com`      |
| `LITESTREAM_ACCESS_KEY_ID`     | R2 API token, access key id (secret)                 |
| `LITESTREAM_SECRET_ACCESS_KEY` | R2 API token, secret access key (secret)             |

**Never in `pr-base`.** A preview with these would replicate its empty chat
database over production's backup. `start.sh` refuses to run Litestream unless
Railway's `RAILWAY_ENVIRONMENT_NAME` is `production`, but that is the second
line of defence, not the first.

## Chat database

The chat has its own SQLite file (`decisions/01-chat.md`), opened and migrated
by the app itself — `start.sh` runs the migrations once more before the server
starts, so the file exists before Litestream watches it.

- **production** — a Railway volume on `/data`, `CHAT_DATABASE_PATH=/data/chat.db`,
  Litestream replicating it to R2 (`apps/web/litestream.yml`). On start, a
  missing file is restored from R2 first; with no backup yet, it starts empty.
  The price of the volume: a few seconds' downtime per deploy, since Railway
  lets only one deployment mount it at a time.
- **pr-base and the previews** — no volume, no Litestream. The file sits in
  the container and every deploy starts with an empty chat, on purpose.

**Emptying the chat** (done once, right before it opened to everyone — kept
for a reset):

```bash
railway ssh                 # into the production service
export "$(tr '\0' '\n' < /proc/1/environ | grep '^PATH=')"
pnpm chat:clear             # shows the file, the messages and read states
pnpm chat:clear --yes       # deletes them
```

The `railway ssh` shell does not get the image's `PATH`, so `node` (under
`/pnpm/bin`, where `pnpm runtime set node` puts it) is not found; the
`export` takes the `PATH` of the running server. Check the first line before
`--yes`: it must name `/data/chat.db`. A bare `data/chat.db` means
`CHAT_DATABASE_PATH` is missing in the shell too — fetch it the same way —
or the script empties a fresh file in the container instead of the volume.

A plain `delete`: Litestream replicates it like any other write, and the ids
carry on. Open chats keep showing the old messages until they are reloaded.
Do not delete the file instead — that needs a restart, and the R2 replica would
bring it back on the next start of an empty volume.

## First-deploy bootstrap

There is no registration flow — authentication goes through the in-app TOTP
login at `/login`, which requires a `users` row with a valid email address.
Reaching `/manager` additionally requires role `manager` or `admin`.

On a fresh database, insert the initial admin user manually:

```sql
INSERT INTO users (name, slug, email, role)
VALUES ('Your Name', 'your-slug', 'your@email.com', 'admin');
```

Via Drizzle Studio or any SQLite/libSQL client. After that, log in at `/login`.

All further user management happens inside the manager under
**Stammdaten → Spieler**.
