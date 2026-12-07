// The HTTP server, for development and production alike — a thin shell around
// `app/handler.server.ts`, which holds the app's request handling. Plain JavaScript and
// outside the build on purpose: it is what loads the build, in development
// through Vite (middleware mode, the app reloaded on every change), in
// production from `dist/`. Owning the `http.Server` here is what lets the
// chat attach its WebSocket `upgrade` in both. See docs/decisions/01-chat.md.
//
// Deliberately no Express: Vite's middleware is Connect-style `(req, res,
// next)`, the same shape as `compression` and `sirv`, chained by hand.
import { createServer } from "node:http";
import path from "node:path";

const DEVELOPMENT = process.env.NODE_ENV === "development";
// Railway injects PORT; locally development keeps Vite's familiar 5173.
const PORT = Number(process.env.PORT) || (DEVELOPMENT ? 5173 : 3000);

const server = createServer();

/** The chat's live channel — kept in step with CHAT_SOCKET_PATH in app/lib/chat/live.server.ts. */
function isChatSocket(req) {
  return req.url?.split("?")[0] === "/chat/socket";
}

if (DEVELOPMENT) {
  const vite = await import("vite");
  const devServer = await vite.createServer({
    // Vite's HMR socket shares this server instead of opening its own port.
    server: { middlewareMode: true, hmr: { server } },
  });

  // The chat's WebSocket. Vite's HMR socket shares this server and handles
  // its own upgrades; ours is only CHAT_SOCKET_PATH.
  server.on("upgrade", async (req, socket, head) => {
    if (!isChatSocket(req)) return;
    try {
      const { handleUpgrade } = await devServer.ssrLoadModule("./app/handler.server.ts");
      await handleUpgrade(req, socket, head);
    } catch (error) {
      console.error(error);
      socket.destroy();
    }
  });

  server.on("request", (req, res) => {
    devServer.middlewares(req, res, async () => {
      try {
        const { handleRequest } = await devServer.ssrLoadModule("./app/handler.server.ts");
        handleRequest(req, res);
      } catch (error) {
        if (error instanceof Error) devServer.ssrFixStacktrace(error);
        console.error(error);
        res.statusCode = 500;
        res.end(error instanceof Error ? error.stack : String(error));
      }
    });
  });
} else {
  const { default: compression } = await import("compression");
  const { default: sirv } = await import("sirv");
  const { handleRequest, handleUpgrade } = await import("./dist/server/index.js");

  const gzip = compression();
  // Two kinds of file in dist/client. Vite's own output under /assets/ carries
  // a content hash in its name — a changed file is a new URL — so a year,
  // immutable, is always safe. What comes from public/ keeps its name (the
  // login mail's logo, /img/logo-email.png): a day, then the ETag answers the
  // revalidation, so a replaced file reaches everyone by the next day.
  const serveAssets = sirv(path.join(import.meta.dirname, "dist/client"), {
    etag: true,
    setHeaders(res, pathname) {
      res.setHeader(
        "Cache-Control",
        pathname.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : "public, max-age=86400",
      );
    },
  });

  // The chat's WebSocket; nothing else upgrades in production.
  server.on("upgrade", (req, socket, head) => {
    if (!isChatSocket(req)) return void socket.destroy();
    handleUpgrade(req, socket, head).catch((error) => {
      console.error(error);
      socket.destroy();
    });
  });

  server.on("request", (req, res) => {
    gzip(req, res, () => {
      serveAssets(req, res, () => {
        handleRequest(req, res);
      });
    });
  });
}

server.listen(PORT, () => {
  console.log(
    `Server listening on http://localhost:${PORT} (${DEVELOPMENT ? "development" : "production"})`,
  );
});
