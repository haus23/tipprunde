// The chat queries against a fresh in-memory database, migrated as the app
// migrates its file. Run from apps/web: `pnpm --filter web test:chat`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { openChatDb } from "./db.server.ts";
import {
  countUnread,
  getReadState,
  insertMessage,
  listMessages,
  markRead,
} from "./queries.server.ts";

const FIRST_PAGE = Number.MAX_SAFE_INTEGER;

void test("messages: insert, then page back from the newest", async () => {
  const db = await openChatDb(":memory:");
  for (let i = 1; i <= 5; i++) {
    const message = await insertMessage.run(db, { user_id: i % 2 ? 1 : 2, body: `Nachricht ${i}` });
    assert.equal(message.id, i);
    assert.match(message.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  }

  const first = await listMessages.run(db, { before: FIRST_PAGE, limit: 2 });
  assert.deepEqual(
    first.map((m) => m.id),
    [5, 4],
  );
  const older = await listMessages.run(db, { before: first.at(-1)!.id, limit: 2 });
  assert.deepEqual(
    older.map((m) => m.id),
    [3, 2],
  );
});

void test("messages: the schema refuses an empty body", async () => {
  const db = await openChatDb(":memory:");
  await assert.rejects(insertMessage.run(db, { user_id: 1, body: "" }));
});

void test("read state: unread counts only others' messages, and never moves back", async () => {
  const db = await openChatDb(":memory:");
  for (const [user_id, body] of [
    [1, "eins"],
    [2, "zwei"],
    [2, "drei"],
    [1, "vier"],
  ] as const) {
    await insertMessage.run(db, { user_id, body });
  }

  assert.equal(await getReadState.run(db, { user_id: 1 }), null);
  assert.equal((await countUnread.run(db, { after: 0, user_id: 1 })).unread, 2);

  await markRead.run(db, { user_id: 1, last_read_id: 2 });
  assert.equal((await getReadState.run(db, { user_id: 1 }))?.last_read_id, 2);
  assert.equal((await countUnread.run(db, { after: 2, user_id: 1 })).unread, 1);

  // A stale tab reports an older position: the newer one stays.
  await markRead.run(db, { user_id: 1, last_read_id: 1 });
  assert.equal((await getReadState.run(db, { user_id: 1 }))?.last_read_id, 2);
});
