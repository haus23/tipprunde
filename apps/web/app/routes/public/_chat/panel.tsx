import { Button, cx } from "@tipprunde/ui";
import { ArrowDownIcon, SendHorizontalIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { ChatMessage } from "#/lib/chat/types.ts";

import { useAttention } from "./use-attention.ts";
import { useStickToBottom } from "./use-stick-to-bottom.ts";

const PAGE_SIZE = 40;
/** A new author line after this long a pause, even from the same sender. */
const GROUP_GAP_MS = 5 * 60 * 1000;
/** Read state goes to the server once scrolling settles, not per message. */
const READ_SYNC_DELAY_MS = 1000;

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

/** Appends what is new, skipping ids already there — a reply may overlap. */
function appendNew(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const last = current.at(-1)?.id ?? 0;
  const fresh = incoming.filter((message) => message.id > last);
  return fresh.length ? [...current, ...fresh] : current;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return (await response.json()) as T;
}

type Props = {
  /** The logged-in user — their own messages sit on the right. */
  currentUserId: number;
  /** How far they have read, from the server: the start of "unread" and "Neu". */
  initialLastReadId: number;
  /** Unread on the server, so the first page loads all of it. */
  initialUnread: number;
  open: boolean;
  onClose: () => void;
  onUnreadChange: (unread: number) => void;
};

/**
 * The chat itself: header, transcript, composer. Rendered inside the shell's
 * drawer and never unmounted once opened, so draft and scroll position
 * survive closing it.
 *
 * Talks to `/chat` (routes/_resources/chat.tsx) with plain `fetch()`, and
 * hears new messages over a WebSocket. Opening the chat, coming back to it
 * and each message sent also ask for what is new — the safety net for a
 * socket that was down (docs/decisions/01-chat.md).
 */
export default function ChatPanel({
  currentUserId,
  initialLastReadId,
  initialUnread,
  open,
  onClose,
  onUnreadChange,
}: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [lastReadId, setLastReadId] = useState(initialLastReadId);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const { scrollerRef, contentRef, atBottom, scrollToBottom, scrollToAndRelease, preparePrepend } =
    useStickToBottom();
  const topRef = useRef<HTMLDivElement>(null);

  const isOwn = useCallback((m: ChatMessage) => m.userId === currentUserId, [currentUserId]);
  const unread = useMemo(
    () => messages.filter((m) => m.id > lastReadId && !isOwn(m)).length,
    [messages, lastReadId, isOwn],
  );

  // Until the first page is in, the shell keeps the server's count.
  useEffect(() => {
    if (loaded) onUnreadChange(unread);
  }, [loaded, unread, onUnreadChange]);

  // The first page: the latest messages, at least every unread one — so the
  // "Neu" line and the count have them all.
  useEffect(() => {
    const limit = Math.max(PAGE_SIZE, initialUnread + 10);
    getJson<{ messages: ChatMessage[]; hasOlder: boolean }>(`/chat?limit=${limit}`)
      .then((page) => {
        setMessages(page.messages);
        setHasOlder(page.hasOlder);
        setLoaded(true);
      })
      .catch(() => setLoadError(true));
    // Once, on mount: the panel stays mounted from then on.
  }, []);

  // What arrived since the newest loaded message.
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const fetchNewer = useCallback(async () => {
    const after = messagesRef.current.at(-1)?.id ?? 0;
    try {
      const { messages: newer } = await getJson<{ messages: ChatMessage[] }>(
        `/chat?after=${after}`,
      );
      setMessages((current) => appendNew(current, newer));
    } catch {
      // The next arrival, or the socket reconnecting, asks again.
    }
  }, []);

  // Live: every new message, pushed over a WebSocket (lib/chat/live.server.ts).
  // Only once the first page is in — that page already holds everything
  // before. A message that leaves a gap after the newest one here (the
  // socket was down for a moment) fetches what is missing instead. After a
  // reconnect — a deploy, a dead spot — the same catch-up runs. Retries back
  // off to half a minute.
  const loadedRef = useRef(false);
  useEffect(() => {
    loadedRef.current = loaded;
  }, [loaded]);
  useEffect(() => {
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let stopped = false;

    function connect() {
      const scheme = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${scheme}://${window.location.host}/chat/socket`);
      socket.addEventListener("open", () => {
        if (attempts > 0 && loadedRef.current) void fetchNewer();
        attempts = 0;
      });
      socket.addEventListener("message", (event) => {
        if (!loadedRef.current || typeof event.data !== "string") return;
        const data = JSON.parse(event.data) as { type: string; messages?: ChatMessage[] };
        if (data.type !== "messages" || !data.messages?.length) return;
        const incoming = data.messages;
        const newest = messagesRef.current.at(-1)?.id ?? 0;
        if (incoming[0]!.id > newest + 1) void fetchNewer();
        else setMessages((current) => appendNew(current, incoming));
      });
      socket.addEventListener("close", () => {
        if (stopped) return;
        retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts++));
      });
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, [fetchNewer]);

  // The reader is here: the chat on screen (open, or docked) and the tab
  // visible and focused. Only then does anything count as read.
  const attending = useAttention();
  const present = open && attending;

  // Coming back (or opening) is when something new could be waiting.
  useEffect(() => {
    if (present && loaded) void fetchNewer();
  }, [present, loaded, fetchNewer]);

  // "Neu" marks the first message the reader had not seen when they arrived —
  // opening the chat, or coming back to the tab or window (docked, the chat
  // never reopens, so returning is its "open"). It is a fixed message, not
  // "everything after the last read one": what arrives while the reader
  // watches is read live and gets no line of its own. It stays put while the
  // new messages get read, and moves only on the next arrival; sending clears
  // it — whoever writes is caught up. The first page arriving counts as an
  // arrival, too.
  const lastReadRef = useRef(lastReadId);
  useEffect(() => {
    lastReadRef.current = lastReadId;
  }, [lastReadId]);
  const [markerId, setMarkerId] = useState<number | null>(null);
  useEffect(() => {
    if (!present || !loaded) return;
    const firstUnread = messagesRef.current.find(
      (m) => m.id > lastReadRef.current && m.userId !== currentUserId,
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
        if (!entry?.isIntersecting) return;
        const before = messagesRef.current[0]?.id;
        if (before === undefined) return;
        setIsLoadingOlder(true);
        getJson<{ messages: ChatMessage[]; hasOlder: boolean }>(
          `/chat?before=${before}&limit=${PAGE_SIZE}`,
        )
          .then((page) => {
            preparePrepend();
            setMessages((current) => [...page.messages, ...current]);
            setHasOlder(page.hasOlder);
          })
          .catch(() => {})
          .finally(() => setIsLoadingOlder(false));
      },
      // A whole view ahead: the next page should be in before a fast scroll
      // reaches the top. Inserting it then corrects the scroll position, and
      // mid-fling that correction feels like a jump — on a Mac trackpad the
      // remaining momentum even carries on through the new messages.
      { root: scroller, rootMargin: "100% 0px 0px 0px" },
    );
    observer.observe(top);
    return () => observer.disconnect();
  }, [scrollerRef, preparePrepend, loaded, hasOlder, isLoadingOlder]);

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
        if (seen.length) setLastReadId((current) => Math.max(current, ...seen));
      },
      { root: scroller, threshold: 0.6 },
    );
    for (const row of scroller.querySelectorAll("[data-id]")) observer.observe(row);
    return () => observer.disconnect();
  }, [present, scrollerRef, messages.length]);

  // The server learns how far the reader got — the badge on their other
  // devices, and on the next page load. Once scrolling settles, and only
  // forward: the server keeps the highest it was told anyway.
  const syncedReadRef = useRef(initialLastReadId);
  useEffect(() => {
    if (lastReadId <= syncedReadRef.current) return;
    const timer = setTimeout(() => {
      const body = new FormData();
      body.set("intent", "read");
      body.set("lastReadId", String(lastReadId));
      void fetch("/chat", { method: "POST", body }).then((response) => {
        if (response.ok) syncedReadRef.current = Math.max(syncedReadRef.current, lastReadId);
      });
    }, READ_SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [lastReadId]);

  // Leaving the page (or the tab going to the background, which on a phone
  // may be the last thing that happens) must not drop what was read in the
  // last second: a beacon outlives the page, a pending timer does not.
  const lastReadForBeacon = useRef(lastReadId);
  useEffect(() => {
    lastReadForBeacon.current = lastReadId;
  }, [lastReadId]);
  useEffect(() => {
    function flush() {
      const id = lastReadForBeacon.current;
      if (id <= syncedReadRef.current) return;
      const body = new FormData();
      body.set("intent", "read");
      body.set("lastReadId", String(id));
      if (navigator.sendBeacon("/chat", body)) syncedReadRef.current = id;
    }
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") flush();
    }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    const form = new FormData();
    form.set("intent", "send");
    form.set("body", body);
    form.set("after", String(messagesRef.current.at(-1)?.id ?? 0));
    try {
      const response = await fetch("/chat", { method: "POST", body: form });
      const result = (await response.json()) as { messages?: ChatMessage[]; error?: string };
      if (!response.ok || !result.messages) {
        setSendError(result.error ?? "Senden hat nicht geklappt. Bitte noch einmal versuchen.");
        return;
      }
      const sent = result.messages;
      setMessages((current) => appendNew(current, sent));
      // Whoever writes is caught up: their own message and all before it.
      const newest = sent.at(-1)?.id;
      if (newest) setLastReadId((current) => Math.max(current, newest));
      setMarkerId(null);
      setDraft("");
      // Your own message always brings you back to the end.
      scrollToBottom();
    } catch {
      setSendError("Senden hat nicht geklappt. Bitte noch einmal versuchen.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-subtle flex h-14 shrink-0 items-center justify-between border-b px-4">
        <h2 className="font-semibold">Chat</h2>
        <Button
          intent="ghost"
          size="icon"
          onPress={onClose}
          // Docked, the chat is always there — nothing to close.
          className="dock:hidden m-0 size-8 p-0"
        >
          <XIcon aria-hidden className="size-4" />
          <span className="sr-only">Chat schließen</span>
        </Button>
      </div>

      <div className="relative min-h-0 flex-1">
        {/* Vertical only: contained on both axes it also swallows the
            browser's sideways swipe-back gesture over the list. */}
        <div
          ref={scrollerRef}
          className="h-full overflow-y-auto overscroll-y-contain [overflow-anchor:none]"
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
            <span className="bg-accent text-accent-fg absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums">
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
          className="border-subtle bg-control placeholder:text-placeholder focus-visible:ring-accent [field-sizing:content] max-h-32 min-h-9 flex-1 resize-none rounded-md border px-3 py-1.5 text-base outline-none focus-visible:ring-2 sm:text-sm"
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
          className="text-accent flex items-center gap-3 pt-4 pb-1 text-xs font-semibold"
        >
          <span className="border-accent flex-1 border-t" />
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
            "max-w-[85%] rounded-md px-3 py-1.5 text-sm break-words whitespace-pre-wrap",
            isOwn ? "bg-chat-own" : "bg-chat-other",
          )}
        >
          {message.body}
        </p>
      </div>
    </div>
  );
}
