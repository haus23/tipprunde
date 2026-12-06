/**
 * A chat message as it travels to the browser: the sender resolved from the
 * domain database by `userId` (the chat database stores the id alone), the
 * time as the ISO 8601 text SQLite keeps — JSON has no dates.
 */
export type ChatMessage = {
  id: number;
  userId: number;
  author: string;
  body: string;
  createdAt: string;
};
