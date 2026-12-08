#!/bin/sh
# The container's start (Dockerfile). Brings the chat database's schema up to
# date, then runs the server — under Litestream in production, on its own
# everywhere else. See docs/deployment.md.
set -eu

# Litestream only where it was configured, and only in production: a preview
# that inherited the variables by mistake would otherwise write its empty
# database over production's backup.
replicate=false
if [ -n "${LITESTREAM_BUCKET:-}" ]; then
  if [ "${RAILWAY_ENVIRONMENT_NAME:-}" = "production" ]; then
    replicate=true
  else
    echo "Litestream: configured, but not run outside production (environment: ${RAILWAY_ENVIRONMENT_NAME:-unknown})" >&2
  fi
fi

if [ "$replicate" = true ]; then
  case "${CHAT_DATABASE_PATH:-}" in
    /*) ;;
    *)
      echo "Litestream: CHAT_DATABASE_PATH must be an absolute path on the volume" >&2
      exit 1
      ;;
  esac
  # A volume that lost its file gets it back from R2; a first start, with no
  # backup yet, goes on with none.
  litestream restore -config litestream.yml -if-db-not-exists -if-replica-exists "$CHAT_DATABASE_PATH"
fi

# Before Litestream watches the file and before the first request: the
# database exists, with its current schema.
node scripts/chat-migrate.ts

if [ "$replicate" = true ]; then
  exec litestream replicate -config litestream.yml -exec "node server.js"
fi
exec node server.js
