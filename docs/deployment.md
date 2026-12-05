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

| Setting        | Value                     | Why                                                |
| -------------- | ------------------------- | -------------------------------------------------- |
| Root Directory | repo root                 | pnpm workspace resolution needs it, not `apps/web` |
| Build Command  | `pnpm --filter web build` |                                                    |
| Start Command  | `pnpm --filter web start` |                                                    |

`pnpm start` sets `NODE_ENV=production` itself (`NODE_ENV=production node
server.js`): the server, React and the draft filter of the Nachspielzeit all
branch on it. Railway sets it too at runtime — measured 2026-11-29 with a probe
PR, the deploy log read `production`; the docs do not say so — which makes the
script's own setting redundant there, but it keeps a local `pnpm start` right
and does not lean on undocumented host behaviour. The build does not need it:
`vite build` runs in production mode either way.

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
| `CHAT`                      | —                  | Chat preview: `admins` or `on`     |
| `CHAT_DATABASE_PATH`        | `data/chat.db`     | The chat's SQLite file             |

The login flow needs all of them, not just the database pair: without
`RESEND_API_KEY` or `APP_SECRET` nobody can get a code, and the failure looks
like a mail problem rather than a missing variable.

`ALERT_EMAIL` has no default on purpose — a wrong guess would send reports into
a mailbox nobody reads, which is worse than none. Unset, errors are logged and
no mail goes out. It is only read by the custom server, so it does nothing in
local development.

`CHAT` is the chat's feature flag while it is built behind it (see
`decisions/01-chat.md`): unset is off, `admins` shows it to admins only, `on`
to every logged-in player. It goes away when the chat ships.

`CHAT_DATABASE_PATH` is where the chat's SQLite file lives, relative to
`apps/web`. Until production has a volume for it, leave it unset — the file
then sits in the container and starts empty after every deploy, which is fine
behind `CHAT=admins` (see `decisions/01-chat.md`).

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
