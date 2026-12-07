import { getChatDb } from "./chat/db.server.ts";
import { broadcastChatMessages } from "./chat/live.server.ts";
import {
  countUnread,
  getReadState,
  insertMessage,
  listMessages,
  listNewer,
  markRead,
} from "./chat/queries.server.ts";
import type { ChatMessage } from "./chat/types.ts";
import type { User } from "./context.ts";
import { db } from "./db.server.ts";

/**
 * Feature flag while the chat is being built (see docs/decisions/01-chat.md).
 * Set `CHAT` per environment:
 *
 * - unset → off for everyone
 * - `admins` → admins only, so the work in progress can ride along on `main`
 *   and be tried on a real phone in production without anyone else seeing it
 * - `on` → every logged-in player
 *
 * Planned stages beyond these: `users` in place of `on`, and `public`, which
 * opens the chat read-only to readers without a login — the very last step.
 * Until then the chat is for logged-in players only. The flag goes away when
 * the chat ships.
 */
const CHAT = process.env["CHAT"];

export function isChatEnabled(user: User | null): user is User {
  if (!user) return false;
  return CHAT === "on" || (CHAT === "admins" && user.role === "admin");
}

export type ChatSummary = {
  /** Messages from others the user has not seen yet — drives the header badge. */
  unread: number;
  /** How far the user has read: the "Neu" line and the unread count start here. */
  lastReadId: number;
};

/** For the shell, on every page: null while the chat is off for this user. */
export async function getChatSummary(user: User | null): Promise<ChatSummary | null> {
  if (!isChatEnabled(user)) return null;
  const chat = await getChatDb();
  const lastReadId = (await getReadState.run(chat, { user_id: user.id }))?.last_read_id ?? 0;
  const { unread } = await countUnread.run(chat, { after: lastReadId, user_id: user.id });
  return { unread, lastReadId };
}

/** A page of history, never more than this many messages. */
export const CHAT_PAGE_MAX = 500;

/**
 * The page before message `before`, oldest first — or the latest page without
 * `before`. `hasOlder` says whether anything older exists, by asking for one
 * message more than the page holds.
 */
export async function loadChatPage(
  limit: number,
  before?: number,
): Promise<{ messages: ChatMessage[]; hasOlder: boolean }> {
  const chat = await getChatDb();
  const rows = await listMessages.run(chat, {
    before: before ?? Number.MAX_SAFE_INTEGER,
    limit: limit + 1,
  });
  const hasOlder = rows.length > limit;
  return { messages: await withAuthors(rows.slice(0, limit).reverse()), hasOlder };
}

/** Everything after message `after`, oldest first. */
export async function loadNewerMessages(after: number): Promise<ChatMessage[]> {
  const chat = await getChatDb();
  return withAuthors(await listNewer.run(chat, { after, limit: CHAT_PAGE_MAX }));
}

/** The length the schema allows; checked here first for a readable answer. */
export const CHAT_BODY_MAX = 2000;

/** Stores a message and pushes it to every open chat. */
export async function postChatMessage(userId: number, body: string): Promise<void> {
  const chat = await getChatDb();
  const row = await insertMessage.run(chat, { user_id: userId, body });
  broadcastChatMessages(await withAuthors([row]));
}

export async function markChatRead(userId: number, lastReadId: number): Promise<void> {
  const chat = await getChatDb();
  await markRead.run(chat, { user_id: userId, last_read_id: lastReadId });
}

/**
 * The sender of each message, by `user_id`, from the domain database — the
 * chat database keeps the id alone, so a renamed player shows today's name
 * everywhere (docs/decisions/01-chat.md). The users table is a few dozen
 * rows: kept whole in memory, fetched again after `NAMES_TTL_MS`, or at once
 * when a message names someone it does not know yet. A rename in the manager
 * or under /konto shows within that time.
 */
const NAMES_TTL_MS = 5 * 60 * 1000;
let names: { map: Map<number, string>; at: number } | undefined;

async function authorNames(ids: number[]): Promise<Map<number, string>> {
  const stale = !names || Date.now() - names.at > NAMES_TTL_MS;
  if (stale || ids.some((id) => !names!.map.has(id))) {
    const users = await db.query.users.findMany({ columns: { id: true, name: true } });
    names = { map: new Map(users.map((user) => [user.id, user.name])), at: Date.now() };
  }
  return names!.map;
}

async function withAuthors(
  rows: { id: number; user_id: number; body: string; created_at: string }[],
): Promise<ChatMessage[]> {
  if (rows.length === 0) return [];
  const map = await authorNames(rows.map((row) => row.user_id));
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    author: map.get(row.user_id) ?? "Unbekannt",
    body: row.body,
    createdAt: row.created_at,
  }));
}
