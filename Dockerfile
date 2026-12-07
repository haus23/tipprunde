# The production image — the app plus Litestream, the chat database's backup
# (docs/decisions/01-chat.md, docs/deployment.md). Railway builds it for every
# environment; whether Litestream runs is decided at start, by
# apps/web/scripts/start.sh, never here.

# pnpm's own image (debian:stable-slim, pnpm on PATH, no Node). Keep in step
# with packageManager in package.json.
FROM ghcr.io/pnpm/pnpm:12.26.0

# Node, installed by pnpm into /pnpm/bin. Keep in step with .node-version.
# `node --version` fails the build here if it did not land on PATH — the
# start script and Litestream's -exec call plain `node`.
RUN pnpm runtime set node 26.14.0 -g && node --version

WORKDIR /app

# The store first, from the lockfile alone: a code change keeps this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN CI=true pnpm install --offline --frozen-lockfile \
  && pnpm --filter web build

COPY --from=litestream/litestream:0.5.19 /usr/local/bin/litestream /usr/local/bin/litestream

ENV NODE_ENV=production
WORKDIR /app/apps/web
CMD ["sh", "scripts/start.sh"]
