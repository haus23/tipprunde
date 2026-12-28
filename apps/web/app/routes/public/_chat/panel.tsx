import { Button, cx } from "@tipprunde/ui";
import { ArrowDownIcon, SendHorizontalIcon, XIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";

import type { ChatMessage } from "#/lib/chat/types.ts";

import { useChat } from "./store.tsx";
import { useAttention } from "./use-attention.ts";
import { useStickToBottom } from "./use-stick-to-bottom.ts";

/** A new author line after this long a pause, even from the same sender. */
const GROUP_GAP_MS = 5 * 60 * 1000;

const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function dayKey(date: Date) {
  return date.toDateString();
}

function dayLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dayKey(date) === dayKey(today)) return "Heute";
  if (dayKey(date) === dayKey(yesterday)) return "Gestern";
  return dayFormat.format(date);
}

type Props = {
  open: boolean;
  /** A column beside the page: always there, nothing to close. */
  docked: boolean;
  onClose: () => void;
};

/**
 * The chat as the reader sees it: header, transcript, composer. Rendered
 * inside the shell's drawer and never unmounted once opened, so draft and
 * scroll position survive closing it.
 *
 * The data — messages, the WebSocket, the read state — is the shell's
 * (`ChatProvider` in `store.tsx`), so the badge and the connection live from
 * the first page view on. What stays here is what needs the view: scrolling,
 * the "Neu" line, and what counts as read because it was on screen.
 */
export default function ChatPanel({ open, docked, onClose }: Props) {
  const chat = useChat()!;
  const { messages, loaded, loadError, hasOlder, isLoadingOlder, lastReadId, unread } = chat;
  const { currentUserId, canWrite, loadOlder, markRead } = chat;
  const location = useLocation();

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const { scrollerRef, contentRef, atBottom, scrollToBottom, scrollToAndRelease, preparePrepend } =
    useStickToBottom();
  const topRef = useRef<HTMLDivElement>(null);

  const isOwn = (m: ChatMessage) => m.userId === currentUserId;

  // The reader is here: the chat on screen (open, or docked) and the tab
  // visible and focused. Only then does anything count as read.
  const attending = useAttention();
  const present = open && attending;

  // "Neu" marks the first message the reader had not seen when they arrived —
  // opening the chat, or coming back to the tab or window (docked, the chat
  // never reopens, so returning is its "open"). It is a fixed message, not
  // "everything after the last read one": what arrives while the reader
  // watches is read live and gets no line of its own. It stays put while the
  // new messages get read, and moves only on the next arrival; sending clears
  // it — whoever writes is caught up. The first page arriving counts as an
  // arrival, too.
  const latest = useRef({ messages, lastReadId });
  useEffect(() => {
    latest.current = { messages, lastReadId };
  }, [messages, lastReadId]);
  const [markerId, setMarkerId] = useState<number | null>(null);
  useEffect(() => {
    if (!present || !loaded) return;
    const firstUnread = latest.current.messages.find(
      (m) => m.id > latest.current.lastReadId && m.userId !== currentUserId,
    );
    setMarkerId(firstUnread?.id ?? null);
  }, [present, loaded, currentUserId]);

  // More unread than fit below it: open at the marker, not at the end, so the
  // first new message is not scrolled past unseen.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const marker = scroller?.querySelector<HTMLElement>("[data-unread-marker]");
    if (!scroller || !marker) return;
    // Where the line sits in the list, whatever the view shows right now: a
    // page that just arrived may not have been scrolled to its end yet.
    const markerAt =
      marker.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top +
      scroller.scrollTop;
    // Above the last screenful, the end would show none of it: start there.
    if (markerAt < scroller.scrollHeight - scroller.clientHeight) scrollToAndRelease(markerAt - 8);
    // Only when the marker is (re)placed — not on every new message.
  }, [scrollerRef, scrollToAndRelease, markerId]);

  // Older history comes in when the top of the list nears the view.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const top = topRef.current;
    if (!scroller || !top || !loaded || !hasOlder || isLoadingOlder) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadOlder(preparePrepend);
      },
      // A whole view ahead: the next page should be in before a fast scroll
      // reaches the top. Inserting it then corrects the scroll position, and
      // mid-fling that correction feels like a jump — on a Mac trackpad the
      // remaining momentum even carries on through the new messages.
      { root: scroller, rootMargin: "100% 0px 0px 0px" },
    );
    observer.observe(top);
    return () => observer.disconnect();
  }, [scrollerRef, preparePrepend, loadOlder, loaded, hasOlder, isLoadingOlder]);

  // A message counts as read once it has been on screen while the reader was
  // present. Recreated on arrival, so whatever is already in view gets
  // reported at once — after the marker effect above has taken its snapshot.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!present || !scroller) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => Number((entry.target as HTMLElement).dataset["id"]));
        if (seen.length) markRead(Math.max(...seen));
      },
      { root: scroller, threshold: 0.6 },
    );
    for (const row of scroller.querySelectorAll("[data-id]")) observer.observe(row);
    return () => observer.disconnect();
  }, [present, scrollerRef, markRead, messages.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    const error = await chat.send(body);
    setSending(false);
    if (error) {
      setSendError(error);
      return;
    }
    setMarkerId(null);
    setDraft("");
    // Your own message always brings you back to the end.
    scrollToBottom();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-subtle bg-header flex h-14 shrink-0 items-center justify-between border-b px-4">
        <h2 className="font-semibold">Chat</h2>
        <Button
          intent="ghost"
          size="icon"
          onPress={onClose}
          // Docked, the chat is always there — the header's 💬 hides it.
          className={cx("m-0 size-8 p-0", docked && "hidden")}
        >
          <XIcon aria-hidden className="size-4" />
          <span className="sr-only">Chat schließen</span>
        </Button>
      </div>

      {/* The list scrolls, so it takes keyboard focus. Its ring is drawn
          here, above it: on the list itself an inset ring lies under the
          bubbles and stops short of the scrollbar. */}
      <div className="has-[>[data-scroller]:focus-visible]:after:ring-accent relative min-h-0 flex-1 after:pointer-events-none after:absolute after:inset-0.5 after:rounded-sm has-[>[data-scroller]:focus-visible]:after:ring-2">
        {/* Vertical only: contained on both axes it also swallows the
            browser's sideways swipe-back gesture over the list. */}
        <div
          ref={scrollerRef}
          data-scroller
          className="h-full overflow-y-auto overscroll-y-contain outline-none [overflow-anchor:none]"
        >
          <div ref={contentRef} className="px-4 pb-3">
            {/* Fixed height whatever it shows: a row changing size above the
                view would shift everything below it. */}
            <div ref={topRef} className="text-subtle flex h-10 items-center justify-center text-xs">
              {loadError
                ? "Der Chat lässt sich gerade nicht laden."
                : !loaded || isLoadingOlder
                  ? "Lädt …"
                  : hasOlder
                    ? ""
                    : "Anfang des Chats"}
            </div>
            <div role="log" aria-label="Nachrichten">
              {messages.map((message, i) => (
                <MessageRow
                  key={message.id}
                  message={message}
                  previous={messages[i - 1]}
                  isFirstUnread={message.id === markerId}
                  isOwn={isOwn(message)}
                />
              ))}
            </div>
          </div>
        </div>

        <Button
          intent="secondary"
          onPress={() => scrollToBottom()}
          className={cx(
            "bg-surface-raised shadow-popover absolute right-4 bottom-3 size-9 rounded-full p-0",
            // Keeps the Button's own hover and press transitions alongside.
            "transition-[opacity,transform,background-color] duration-150",
            atBottom && "pointer-events-none translate-y-2 opacity-0",
          )}
          // Out of the tab order while it is invisible.
          excludeFromTabOrder={atBottom}
        >
          <ArrowDownIcon aria-hidden className="size-4" />
          <span className="sr-only">Zu den neuesten Nachrichten</span>
          {unread > 0 && (
            <span className="bg-brand text-brand-fg absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums">
              {unread}
            </span>
          )}
        </Button>
      </div>

      {sendError && (
        <p role="alert" className="text-error border-subtle shrink-0 border-t px-4 pt-2 text-xs">
          {sendError}
        </p>
      )}
      {canWrite ? (
        <form
          className="border-subtle flex shrink-0 items-end gap-2 border-t p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter sends on a real keyboard; on touch screens it is a line
              // break and the button sends, as in every messenger.
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                !window.matchMedia("(pointer: coarse)").matches
              ) {
                event.preventDefault();
                void send();
              }
            }}
            rows={1}
            aria-label="Nachricht"
            placeholder="Nachricht"
            // field-sizing grows the box with its text — progressive
            // enhancement (not Baseline yet); without it the single row
            // scrolls internally.
            className="border-strong bg-control placeholder:text-placeholder focus-visible:ring-accent field-sizing-content max-h-32 min-h-9 flex-1 resize-none rounded-md border px-3 py-1.5 text-base outline-none focus-visible:ring-2 sm:text-sm"
          />
          <Button
            type="submit"
            isDisabled={!draft.trim() || sending}
            // Nothing to send reads as neutral, not as a faded accent.
            className="disabled:bg-control disabled:text-subtle size-9 shrink-0 p-0 disabled:opacity-100"
          >
            <SendHorizontalIcon aria-hidden className="size-4" />
            <span className="sr-only">Senden</span>
          </Button>
        </form>
      ) : (
        // Without a login the chat is read-only. Back to this very page after
        // logging in — the chat is part of the shell, not a page of its own.
        // Same height as the composer it stands in for.
        <div className="border-subtle flex shrink-0 justify-center border-t p-3 text-sm">
          <Link
            to={`/login?redirectTo=${encodeURIComponent(location.pathname + location.search)}`}
            className="text-accent focus-visible:ring-accent flex h-9 items-center rounded-sm px-2 font-semibold outline-none hover:underline focus-visible:ring-2"
          >
            Zum Mitschreiben anmelden
          </Link>
        </div>
      )}
    </div>
  );
}

function MessageRow({
  message,
  previous,
  isFirstUnread,
  isOwn,
}: {
  message: ChatMessage;
  previous: ChatMessage | undefined;
  isFirstUnread: boolean;
  isOwn: boolean;
}) {
  const createdAt = new Date(message.createdAt);
  const previousAt = previous && new Date(previous.createdAt);
  const newDay = !previousAt || dayKey(previousAt) !== dayKey(createdAt);
  const newGroup =
    newDay ||
    isFirstUnread ||
    previous.userId !== message.userId ||
    createdAt.getTime() - previousAt.getTime() > GROUP_GAP_MS;

  return (
    <div data-id={message.id}>
      {newDay && (
        <div className="text-subtle flex items-center gap-3 pt-4 pb-1 text-xs">
          <span className="border-subtle flex-1 border-t" />
          {dayLabel(createdAt)}
          <span className="border-subtle flex-1 border-t" />
        </div>
      )}
      {isFirstUnread && (
        <div
          data-unread-marker
          className="text-brand flex items-center gap-3 pt-4 pb-1 text-xs font-semibold"
        >
          <span className="border-brand flex-1 border-t" />
          Neu<span className="sr-only"> – ungelesene Nachrichten ab hier</span>
        </div>
      )}
      <div
        className={cx(
          "flex flex-col",
          isOwn ? "items-end" : "items-start",
          newGroup ? "pt-3" : "pt-1",
        )}
      >
        {newGroup && (
          <div className="text-subtle mb-1 px-1 text-xs">
            <span className="text-app font-semibold">{message.author}</span>{" "}
            {timeFormat.format(createdAt)}
          </div>
        )}
        <p
          data-scroll-anchor
          className={cx(
            "max-w-[85%] rounded-md px-3 py-1.5 text-sm wrap-break-word whitespace-pre-wrap",
            isOwn ? "bg-chat-own" : "bg-chat-other",
          )}
        >
          {message.body}
        </p>
      </div>
    </div>
  );
}
