import type { IncomingMessage, RequestListener } from "node:http";
import type { Duplex } from "node:stream";

import { createRequestListener } from "@remix-run/node-fetch-server";
import { createRequestHandler, RouterContextProvider, type ServerBuild } from "react-router";

import { chatAccess } from "#/lib/chat.server.ts";
import { acceptChatSocket, CHAT_SOCKET_PATH, refuseChatSocket } from "#/lib/chat/live.server.ts";
import { userContext } from "#/lib/context.ts";
import { reportServerError } from "#/lib/error-report.server.ts";
import { getSessionUser } from "#/lib/session.server.ts";

// The app's request handling, as a plain Node listener — not a server: it
// starts nothing and listens nowhere, `../server.js` does that. Built by Vite as part
// of the SSR build (an input in vite.config.ts), so it shares one module graph
// with the app — one `context.ts`, so `userContext` read here is the same one
// the root middleware sets. The HTTP server around it lives in `../server.js`,
// which runs it through Vite in development and from `dist/server` in
// production. See docs/decisions/02-hosting-railway.md and 01-chat.md.

/**
 * React Router reads its error hook off the build object — `build.entry.module
 * .handleError`, with a console.error fallback when it is absent — so putting
 * one there covers loaders, actions, resource routes and document rendering
 * alike. The documented route is to reveal `entry.server.tsx` and export it
 * from there, but that means owning 86 lines of streaming, bot detection and
 * timeout handling for the sake of this one hook.
 *
 * Production only: development keeps React Router's console output — nobody
 * wants an alert mail for every typo in a loader, and `apps/web/.env` may well
 * carry an `ALERT_EMAIL`.
 */
function withErrorReporting(build: ServerBuild): ServerBuild {
  if (process.env.NODE_ENV !== "production") return build;
  return {
    ...build,
    entry: {
      ...build.entry,
      module: {
        ...build.entry.module,
        handleError: (error, { request, context }) => {
          reportServerError(error, request, context.get(userContext));
        },
      },
    },
  };
}

// The build is loaded per request rather than once: in development Vite hands
// out a fresh one after every change, or HMR would never reach the server. In
// production the import is cached after the first call, so this costs nothing.
const requestHandler = createRequestHandler(
  async () =>
    withErrorReporting((await import("virtual:react-router/server-build")) as ServerBuild),
  process.env.NODE_ENV,
);

// Built here rather than with `@react-router/node`'s wrapper, which is the
// same three lines but passes no listener options — and `trustProxy` is the
// one we need. Without it the request URL takes its protocol from the socket,
// which behind Railway's TLS-terminating proxy is plain http. React Router
// then compares that against the browser's `Origin: https://…`, reads the
// mismatch as a CSRF attempt and answers every action with 400. Railway
// overwrites the `X-Forwarded-*` headers, so trusting them is sound; locally
// nothing sends them and the behaviour is unchanged.
export const handleRequest: RequestListener = createRequestListener(
  (request) => requestHandler(request, new RouterContextProvider()),
  {
    trustProxy: true,
  },
);

/**
 * The chat's WebSocket upgrade, run by `../server.js` for `CHAT_SOCKET_PATH`
 * (every other upgrade — Vite's HMR in development — is not passed here).
 * The same gate as reading `/chat`: whoever the chat flag lets read — at
 * `public` also readers without a login. The socket only ever pushes.
 *
 * Two checks before the session:
 * - **Origin.** A WebSocket is not bound by the same-origin policy, and a
 *   handshake carries the browser's cookies — so another site's page could
 *   open one in a logged-in player's name. Only a handshake from this host
 *   is taken. Behind Railway's proxy the public host is `X-Forwarded-Host`,
 *   trusted as `handleRequest` trusts it.
 * - **Errors on the raw socket**, before `ws` has it, must not reach the
 *   process.
 *
 * A socket opened stays open past a logout or a revoked session: it only
 * ever receives what the same player could read a moment before, and the
 * next page load closes it.
 */
export async function handleUpgrade(
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
): Promise<void> {
  socket.on("error", () => socket.destroy());

  const forwardedHost = req.headers["x-forwarded-host"];
  const host =
    (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(",")[0]?.trim() ??
    req.headers.host;
  let originHost: string | undefined;
  try {
    originHost = req.headers.origin ? new URL(req.headers.origin).host : undefined;
  } catch {
    originHost = undefined;
  }
  if (!host || originHost !== host) return refuseChatSocket(socket, 403, "Forbidden");

  const request = new Request(new URL(req.url ?? CHAT_SOCKET_PATH, `http://${host}`), {
    headers: { cookie: req.headers.cookie ?? "" },
  });
  const user = await getSessionUser(request).catch(() => null);
  if (!chatAccess(user)) return refuseChatSocket(socket, 401, "Unauthorized");

  acceptChatSocket(req, socket, head);
}
