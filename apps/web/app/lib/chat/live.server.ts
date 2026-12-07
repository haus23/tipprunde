import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

import { type WebSocket, WebSocketServer } from "ws";

import type { ChatMessage } from "./types.ts";

/**
 * The chat's live channel: every open chat holds a WebSocket, and each new
 * message is pushed down all of them (docs/decisions/01-chat.md, step 3).
 * One way only — sending and the read state stay `POST /chat`, with the
 * checks that endpoint already has.
 *
 * Kept on `globalThis`: in development Vite evaluates this module again after
 * every change, and the sockets opened under the old copy must still be the
 * ones a new message goes to. In production it is evaluated once anyway.
 */

/** Where the panel connects; any other upgrade (Vite's HMR) is not ours. */
export const CHAT_SOCKET_PATH = "/chat/socket";

/** Ping each socket this often; one that has not answered since is dropped. */
const HEARTBEAT_MS = 30_000;

type Hub = { wss: WebSocketServer };
const store = globalThis as { __chatHub?: Hub };

function hub(): Hub {
  if (store.__chatHub) return store.__chatHub;

  const wss = new WebSocketServer({ noServer: true });
  const alive = new WeakMap<WebSocket, boolean>();
  wss.on("connection", (ws) => {
    alive.set(ws, true);
    ws.on("pong", () => alive.set(ws, true));
    // A socket error (a phone dropping off the network) must not reach the
    // process: closing is all there is to do.
    ws.on("error", () => ws.terminate());
  });

  // A connection lost without a close frame — a phone that went to sleep, a
  // proxy that dropped it — would otherwise stay in the list for ever.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  store.__chatHub = { wss };
  return store.__chatHub;
}

/** Takes over an upgrade that has passed the checks in `handler.server.ts`. */
export function acceptChatSocket(req: IncomingMessage, socket: Duplex, head: Buffer): void {
  const { wss } = hub();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
}

/** Answers an upgrade with an HTTP status and closes it. */
export function refuseChatSocket(socket: Duplex, status: number, reason: string): void {
  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

/** Pushes new messages to every open chat, the sender's own included. */
export function broadcastChatMessages(messages: ChatMessage[]): void {
  if (messages.length === 0) return;
  const data = JSON.stringify({ type: "messages", messages });
  for (const ws of hub().wss.clients) {
    if (ws.readyState === ws.OPEN) ws.send(data);
  }
}
