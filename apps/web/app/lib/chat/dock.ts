/**
 * Whether the chat's docked column is shown on wide screens — the reader's
 * choice, kept in a cookie because the server render must reserve the column
 * (or not) before hydration; `localStorage` would make the page jump on every
 * load (docs/decisions/01-chat.md). Written by the browser itself: it is a
 * layout preference, not a secret, and setting it needs no round trip.
 */
export const CHAT_DOCK_COOKIE = "__chat-dock";

const MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Hidden until the reader opens it — with a login or without: the chat stays
 * a click away and the page keeps its full width until someone asks for it.
 */
export function isDockShown(cookie: string | null | undefined): boolean {
  return cookie === "shown";
}

/** Stores the choice, in the browser. */
export function storeDockShown(shown: boolean): void {
  document.cookie = `${CHAT_DOCK_COOKIE}=${shown ? "shown" : "hidden"}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax`;
}
