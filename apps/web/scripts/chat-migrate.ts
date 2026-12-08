// Opens the chat database once, which creates it if missing and runs its
// migrations (app/lib/chat/db.server.ts). Run by scripts/start.sh before the
// server and Litestream start.
import { chatDbPath, openChatDb } from "../app/lib/chat/db.server.ts";

const db = await openChatDb(chatDbPath);
db.close();
console.log(`Chat database ready: ${chatDbPath}`);
