import {
  CHAT_BODY_MAX,
  CHAT_PAGE_MAX,
  canWriteChat,
  chatAccess,
  loadChatPage,
  loadNewerMessages,
  markChatRead,
  postChatMessage,
} from "#/lib/chat.server.ts";
import { userContext } from "#/lib/context.ts";

import type { Route } from "./+types/chat";

/**
 * The chat's endpoint, for the panel's own `fetch()` calls rather than
 * fetchers: a fetcher's action makes React Router revalidate every loader of
 * the page, on every message sent. Read without WebSockets for now — the
 * panel asks for what is new when it opens, when the reader comes back, and
 * with each message it sends (docs/decisions/01-chat.md, step 2).
 *
 * Reading for everyone the flag lets in — at `public` that includes readers
 * without a login. Writing (sending, the read state) only with a session the
 * flag lets in, checked here and not just hidden in the UI. Resource routes
 * skip React Router's CSRF check, but the session cookie is `SameSite=Lax`,
 * so a cross-site POST never carries it and fails the gate here.
 *
 * Never indexed, never cached: the chat is not part of any page's HTML.
 */
const HEADERS = { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" };

/** A form field as text — `FormData` may also hold files. */
function field(form: FormData, name: string): string | null {
  const value = form.get(name);
  return typeof value === "string" ? value : null;
}

function positiveInt(value: string | null): number | undefined {
  const n = Number(value);
  return value !== null && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/**
 * `?after=<id>` — what is new since that message.
 * `?before=<id>&limit=<n>` — the page before it; without `before`, the latest.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  if (!chatAccess(user)) return new Response("Not Found", { status: 404, headers: HEADERS });

  const params = new URL(request.url).searchParams;
  const after = positiveInt(params.get("after"));
  if (after !== undefined) {
    return Response.json({ messages: await loadNewerMessages(after) }, { headers: HEADERS });
  }
  const limit = Math.min(Math.max(positiveInt(params.get("limit")) ?? 40, 1), CHAT_PAGE_MAX);
  const before = positiveInt(params.get("before"));
  return Response.json(await loadChatPage(limit, before), { headers: HEADERS });
}

/**
 * `intent=send` with `body` and `after` — answers with everything after
 * `after`, the sender's own message included, so whatever others wrote in
 * between arrives with it.
 * `intent=read` with `lastReadId` — read up to there (never moves back).
 */
export async function action({ request, context }: Route.ActionArgs) {
  const user = context.get(userContext);
  if (!canWriteChat(user)) return new Response("Not Found", { status: 404, headers: HEADERS });

  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "send") {
    const body = (field(form, "body") ?? "").trim();
    if (!body || body.length > CHAT_BODY_MAX) {
      return Response.json(
        { error: `Eine Nachricht hat 1 bis ${CHAT_BODY_MAX} Zeichen.` },
        { status: 400, headers: HEADERS },
      );
    }
    const after = positiveInt(field(form, "after")) ?? 0;
    await postChatMessage(user.id, body);
    return Response.json({ messages: await loadNewerMessages(after) }, { headers: HEADERS });
  }

  if (intent === "read") {
    const lastReadId = positiveInt(field(form, "lastReadId"));
    if (lastReadId === undefined)
      return new Response("Bad Request", { status: 400, headers: HEADERS });
    await markChatRead(user.id, lastReadId);
    return new Response(null, { status: 204, headers: HEADERS });
  }

  return new Response("Bad Request", { status: 400, headers: HEADERS });
}
