import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { ChatMessage } from "#/lib/chat/types.ts";

import { useAttention } from "./use-attention.ts";

const PAGE_SIZE = 40;
/** Where a reader without a login keeps their read state: this browser. */
const LOCAL_READ_KEY = "chat:lastReadId";
/** Read state goes to the server once scrolling settles, not per message. */
const READ_SYNC_DELAY_MS = 1000;

/** Appends what is new, skipping ids already there — a reply may overlap. */
function appendNew(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const last = current.at(-1)?.id ?? 0;
  const fresh = incoming.filter((message) => message.id > last);
  return fresh.length ? [...current, ...fresh] : current;
}

/** Storage can be off or full; the read state is then simply not kept. */
function readLocal(): number {
  try {
    return Number(localStorage.getItem(LOCAL_READ_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeLocal(id: number): void {
  try {
    localStorage.setItem(LOCAL_READ_KEY, String(id));
  } catch {
    // Not kept — the next visit counts from the newest message again.
  }
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return (await response.json()) as T;
}

type ChatStore = {
  /** Null for a reader without a login. */
  currentUserId: number | null;
  /** Logged in and let in: may send. Otherwise the chat is read-only. */
  canWrite: boolean;
  messages: ChatMessage[];
  /** The first page is in. */
  loaded: boolean;
  loadError: boolean;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  lastReadId: number;
  /** Messages from others after `lastReadId` — the header badge and the jump button. */
  unread: number;
  /** Loads the page before the oldest message; `beforeInsert` runs right before it goes in. */
  loadOlder: (beforeInsert: () => void) => void;
  /** Read up to `id` (never moves back). */
  markRead: (id: number) => void;
  /** Sends a message; resolves to an error text, or null once it is in. */
  send: (body: string) => Promise<string | null>;
};

const ChatContext = createContext<ChatStore | null>(null);

/** The chat's data, for the panel and the header badge. Null without the chat. */
export function useChat(): ChatStore | null {
  return useContext(ChatContext);
}

type ProviderProps = {
  currentUserId: number | null;
  canWrite: boolean;
  /**
   * How far the user has read, from the server: the start of "unread" and
   * "Neu". Null without a login — the read state is then this browser's.
   */
  initialLastReadId: number | null;
  /** Unread on the server, so the first page loads all of it. */
  initialUnread: number;
  children: ReactNode;
};

/**
 * The chat's data layer, held by the public shell for every user the chat is
 * on for — so the connection and the unread count live from the first page
 * view, not only once the panel was opened (on a phone, the badge in the
 * header is the only sign of the chat until then). The panel, still loaded
 * lazily, only shows what this holds.
 *
 * It loads the first page at once, hears new messages over the WebSocket
 * (lib/chat/live.server.ts), and catches up with `/chat?after=` after a
 * reconnect, on a gap, and whenever the reader comes back to the tab — the
 * safety net for a socket that was down. Read state goes to the server a
 * second after it settles, and by beacon when the page is left or hidden
 * (docs/decisions/01-chat.md). Without a login it stays in `localStorage`.
 */
export function ChatProvider({
  currentUserId,
  canWrite,
  initialLastReadId,
  initialUnread,
  children,
}: ProviderProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [lastReadId, setLastReadId] = useState(initialLastReadId ?? 0);
  const readStateInBrowser = initialLastReadId === null;

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const loadedRef = useRef(false);
  useEffect(() => {
    loadedRef.current = loaded;
  }, [loaded]);

  // Until the first page is in, the server's count stands.
  const unread = useMemo(
    () =>
      loaded
        ? messages.filter((m) => m.id > lastReadId && m.userId !== currentUserId).length
        : initialUnread,
    [loaded, messages, lastReadId, currentUserId, initialUnread],
  );

  // Without a login the read state is this browser's — read before the first
  // page arrives. A reader seen for the first time has read nothing, yet
  // counting the whole history as unread would greet them with a full badge:
  // they start at the newest message instead, and the badge counts what
  // arrives from then on.
  const isNewReader = useRef(false);
  useEffect(() => {
    if (!readStateInBrowser) return;
    const stored = readLocal();
    if (stored) setLastReadId(stored);
    else isNewReader.current = true;
  }, [readStateInBrowser]);

  // The first page: the latest messages, at least every unread one — so the
  // "Neu" line and the count have them all.
  useEffect(() => {
    const limit = Math.max(PAGE_SIZE, initialUnread + 10);
    getJson<{ messages: ChatMessage[]; hasOlder: boolean }>(`/chat?limit=${limit}`)
      .then((page) => {
        setMessages(page.messages);
        setHasOlder(page.hasOlder);
        const newest = page.messages.at(-1)?.id ?? 0;
        if (isNewReader.current) setLastReadId(newest);
        // A stored position past the newest message belongs to a chat that is
        // gone — emptied with its ids restarting, as in every PR preview,
        // which has no volume. Left alone, nothing would count as unread
        // until the ids caught up again.
        else if (readStateInBrowser) setLastReadId((current) => Math.min(current, newest));
        setLoaded(true);
      })
      .catch(() => setLoadError(true));
    // Once per user: the provider is keyed by the user in the shell.
  }, [readStateInBrowser]);

  // What arrived since the newest loaded message.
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

  // Live: every new message, pushed over the WebSocket. Only once the first
  // page is in — that page already holds everything before. A message that
  // leaves a gap after the newest one here fetches what is missing instead;
  // so does every reconnect. Retries back off to half a minute.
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

  // Coming back to the tab is when something could have been missed.
  const attending = useAttention();
  useEffect(() => {
    if (attending && loaded) void fetchNewer();
  }, [attending, loaded, fetchNewer]);

  const loadOlder = useCallback((beforeInsert: () => void) => {
    const before = messagesRef.current[0]?.id;
    if (before === undefined) return;
    setIsLoadingOlder(true);
    getJson<{ messages: ChatMessage[]; hasOlder: boolean }>(
      `/chat?before=${before}&limit=${PAGE_SIZE}`,
    )
      .then((page) => {
        beforeInsert();
        setMessages((current) => [...page.messages, ...current]);
        setHasOlder(page.hasOlder);
      })
      .catch(() => {})
      .finally(() => setIsLoadingOlder(false));
  }, []);

  const markRead = useCallback((id: number) => {
    setLastReadId((current) => Math.max(current, id));
  }, []);

  // The server learns how far the reader got — the badge on their other
  // devices, and on the next page load. Once it settles, and only forward:
  // the server keeps the highest it was told anyway.
  // Without a login, this browser keeps it.
  const syncedReadRef = useRef(initialLastReadId ?? 0);
  useEffect(() => {
    if (readStateInBrowser) {
      // Only once the first page is in: before that, the position may still
      // be the initial 0 or a stale one about to be corrected.
      if (loaded) writeLocal(lastReadId);
      return;
    }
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
  }, [lastReadId, readStateInBrowser, loaded]);

  // Leaving the page (or the tab going to the background, which on a phone
  // may be the last thing that happens) must not drop what was read in the
  // last second: a beacon outlives the page, a pending timer does not.
  const lastReadForBeacon = useRef(lastReadId);
  useEffect(() => {
    lastReadForBeacon.current = lastReadId;
  }, [lastReadId]);
  useEffect(() => {
    if (readStateInBrowser) return;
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
  }, [readStateInBrowser]);

  const send = useCallback(
    async (body: string): Promise<string | null> => {
      if (!canWrite) return "Zum Mitschreiben bitte anmelden.";
      const failed = "Senden hat nicht geklappt. Bitte noch einmal versuchen.";
      const form = new FormData();
      form.set("intent", "send");
      form.set("body", body);
      form.set("after", String(messagesRef.current.at(-1)?.id ?? 0));
      try {
        const response = await fetch("/chat", { method: "POST", body: form });
        const result = (await response.json()) as { messages?: ChatMessage[]; error?: string };
        if (!response.ok || !result.messages) return result.error ?? failed;
        const sent = result.messages;
        setMessages((current) => appendNew(current, sent));
        // Whoever writes is caught up: their own message and all before it.
        const newest = sent.at(-1)?.id;
        if (newest) setLastReadId((current) => Math.max(current, newest));
        return null;
      } catch {
        return failed;
      }
    },
    [canWrite],
  );

  const store = useMemo<ChatStore>(
    () => ({
      currentUserId,
      canWrite,
      messages,
      loaded,
      loadError,
      hasOlder,
      isLoadingOlder,
      lastReadId,
      unread,
      loadOlder,
      markRead,
      send,
    }),
    [
      currentUserId,
      canWrite,
      messages,
      loaded,
      loadError,
      hasOlder,
      isLoadingOlder,
      lastReadId,
      unread,
      loadOlder,
      markRead,
      send,
    ],
  );

  return <ChatContext value={store}>{children}</ChatContext>;
}
