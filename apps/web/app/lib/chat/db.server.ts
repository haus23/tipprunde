import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { migrate } from "reylo";

/**
 * Opens the chat database — a SQLite file of its own, apart from the domain
 * database on Turso (docs/decisions/01-chat.md) — and brings its schema up to
 * date before anything reads it.
 *
 * `node:sqlite` is Node's built-in driver: no native dependency to build, and
 * Reylo runs its queries on it as on any other. The migrations in `chat/`
 * run through Reylo's own deploy, on this very connection, every time the
 * database is opened: a fresh file — the norm on Railway until the chat has a
 * volume — gets its tables before the first query.
 *
 * WAL lets the readers (every open chat) carry on while one write is in
 * progress, and is what Litestream replicates. `busy_timeout` makes a second
 * writer wait for the first instead of failing at once.
 */
export async function openChatDb(file: string): Promise<DatabaseSync> {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("pragma journal_mode = wal");
  db.exec("pragma busy_timeout = 5000");
  await migrate(db);
  return db;
}

/** `CHAT_DATABASE_PATH`, or the local development file. Relative to `apps/web`. */
export const chatDbPath = process.env["CHAT_DATABASE_PATH"] ?? "data/chat.db";

let chatDb: Promise<DatabaseSync> | undefined;

/**
 * The app's one connection to the chat database, opened (and migrated) on
 * first use. SQLite in WAL mode serves every request from it: reads never wait,
 * and the rare writes are one short insert each.
 */
export function getChatDb(): Promise<DatabaseSync> {
  chatDb ??= openChatDb(chatDbPath);
  return chatDb;
}
