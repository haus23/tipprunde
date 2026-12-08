// Empties the chat: every message and every read state. Run once before the
// chat opened to everyone, kept for a reset — in the container (`railway
// ssh`, mind the `PATH`), see docs/deployment.md. A plain delete, so Litestream replicates it like any
// other write. `sqlite_sequence` stays: ids carry on, and a browser that still
// knows an old id never mistakes a new message for one it has read.
//
//   node scripts/chat-clear.ts        shows what would go
//   node scripts/chat-clear.ts --yes  deletes it
import { chatDbPath, openChatDb } from "../app/lib/chat/db.server.ts";

const db = await openChatDb(chatDbPath);
const count = (table: string) =>
  (db.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;
console.log(`${chatDbPath}: ${count("messages")} messages, ${count("read_state")} read states`);

if (process.argv.includes("--yes")) {
  db.exec("begin; delete from messages; delete from read_state; commit;");
  console.log("Emptied. Open chats show the old messages until they are reloaded.");
} else {
  console.log("Nothing deleted — run again with --yes.");
}
db.close();
