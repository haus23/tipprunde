import antonLatin from "@fontsource/anton/files/anton-latin-400-normal.woff2?url";
import { Logo, cx } from "@tipprunde/ui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Link,
  Outlet,
  isRouteErrorResponse,
  useLocation,
  useNavigate,
  useNavigation,
  useRouteError,
  useRouteLoaderData,
} from "react-router";

import { championshipBasePath } from "#/components/championship-scope.tsx";
import { ColorSchemeToggle } from "#/components/color-scheme-toggle.tsx";
import { type ChatSummary, getChatSummary } from "#/lib/chat.server.ts";
import { CHAT_DOCK_COOKIE, isDockShown, storeDockShown } from "#/lib/chat/dock.ts";
import type { User } from "#/lib/context.ts";
import { userContext } from "#/lib/context.ts";
import { getCookie } from "#/lib/cookies.server.ts";
import type { loader as rootLoader } from "#/root.tsx";

import type { Route } from "./+types/_layout";
import { ChatDrawer, ChatToggle } from "./_chat/drawer.tsx";
import { ChatProvider } from "./_chat/store.tsx";
import { PublicNavLink } from "./_nav-link.tsx";
import { NavigationProgress } from "./_navigation-progress.tsx";
import { useContentScroll } from "./_use-content-scroll.ts";
import { UserArea } from "./_user-area.tsx";

// `to` is relative to the championship in scope; "" is the championship's
// own page, its table. `section` lists the paths an item stays active on —
// the table also owns the Verlauf and Regelwerk tabs of its rahmen.
const navItems = [
  { to: "", label: "Tabelle", section: ["", "/zusatzfragen", "/regelwerk", "/verlauf"] },
  { to: "/tipps", label: "Spieler", section: ["/tipps"] },
  { to: "/spiele", label: "Spiele", section: ["/spiele"] },
] as const;

function isInSection(pathname: string, basePath: string, section: readonly string[]) {
  return section.some((path) => {
    const target = `${basePath}${path}`;
    return pathname === target || (path !== "" && pathname.startsWith(`${target}/`));
  });
}

// Anton sets every page title and the table's points, all above the fold —
// fetched with the HTML instead of after the CSS, so it is usually there
// before first paint. Same Vite-hashed URL as the @font-face in app.css, so
// the preload is what the font face then uses. Anton is the app's own face,
// whichever theme shows. Public pages only: the manager shows Anton just in
// its small header title.
export const links: Route.LinksFunction = () => [
  { rel: "preload", href: antonLatin, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
];

export async function loader({ request, context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  return {
    user,
    chat: await getChatSummary(user),
    chatDock: isDockShown(getCookie(request, CHAT_DOCK_COOKIE)),
  };
}

export default function PublicLayout({ loaderData }: Route.ComponentProps) {
  return (
    <PublicShell user={loaderData.user} chat={loaderData.chat} chatDock={loaderData.chatDock}>
      <Outlet />
    </PublicShell>
  );
}

/**
 * Errors below this layout keep the shell — a 404 should still look like the
 * site, the way the old web app's notFoundComponent did.
 */
export function ErrorBoundary() {
  const error = useRouteError();
  const root = useRouteLoaderData<typeof rootLoader>("root");
  // Present when the error came from below — this layout's own loader ran.
  const layout = useRouteLoaderData<typeof loader>("routes/public/_layout");
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <PublicShell
      user={root?.user ?? null}
      chat={layout?.chat ?? null}
      chatDock={layout?.chatDock ?? false}
    >
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <title>{isNotFound ? "Seite nicht gefunden · runde.tips" : "Fehler · runde.tips"}</title>
        <h1 className="page-title text-2xl">
          {isNotFound ? "Seite nicht gefunden" : "Etwas ist schiefgelaufen"}
        </h1>
        <p className="text-subtle text-sm">
          {isNotFound && typeof error.data === "string" && error.data
            ? error.data
            : isNotFound
              ? "Diese Seite existiert nicht."
              : "Bitte versuche es später noch einmal."}
        </p>
        {/* Never leak internals to visitors — details are a dev affordance. */}
        {import.meta.env.DEV && !isNotFound && (
          <pre className="bg-surface-raised text-subtle max-w-xl overflow-auto rounded-md p-4 text-left text-xs">
            {error instanceof Error ? (error.stack ?? error.message) : String(error)}
          </pre>
        )}
        <Link to="/" className="text-accent text-sm transition-colors hover:underline">
          Zur Startseite
        </Link>
      </div>
    </PublicShell>
  );
}

function PublicShell({
  user,
  chat,
  chatDock,
  children,
}: {
  user: User | null;
  /** Null only in the error boundary, when this layout's loader did not run. */
  chat: ChatSummary | null;
  /** The docked column is shown on wide screens — from the cookie, see lib/chat/dock.ts. */
  chatDock: boolean;
  children: React.ReactNode;
}) {
  // The nav follows whichever championship is in scope, so browsing an archived
  // season stays in that season — the same way the manager sidebar keeps to
  // /manager/:slug. Outside any season (/, /archiv, /login, 404) it points at
  // the running one under /turnier.
  const location = useLocation();
  const { pathname } = location;
  const basePath = championshipBasePath(pathname);

  // The open chat is a history entry of its own, `#chat`: Android's back
  // gesture (and the browser's back button) then closes the chat instead of
  // leaving the page beneath it. Opening runs no loaders (adding a hash is a
  // hash-only change to React Router); closing does once — dropping a hash is
  // not, so the page's loaders revalidate. Accepted: one cheap refetch per
  // close, against a `shouldRevalidate` on every public route. The hash never
  // reaches the server, so it only counts once hydrated — otherwise the first
  // client render would differ from the server's.
  const navigate = useNavigate();
  const [hydrated, setHydrated] = useState(false);
  // Arrived on a `#chat` link: the drawer is simply open, it does not slide in
  // over the page the reader came to see. Reset on the first close, which
  // animates as usual.
  const [chatOpenOnLoad, setChatOpenOnLoad] = useState(false);
  useEffect(() => {
    setHydrated(true);
    if (window.location.hash === "#chat") setChatOpenOnLoad(true);
  }, []);
  // Read from where the router is heading, not where it is: a close waits on
  // that revalidation, and the drawer should not wait with it.
  const target = useNavigation().location ?? location;
  const chatOpen = !!chat && hydrated && target.hash === "#chat";

  // From the `dock` breakpoint the chat is a column beside the content: no
  // overlay, so nothing goes inert, nothing locks. The breakpoint lives in
  // CSS too (`dock:`), which places everything from the server render on;
  // this copy only switches the overlay's behaviour. The reader can hide the
  // column with the header's 💬 — the choice sits in a cookie, so the server
  // render already knows (lib/chat/dock.ts). Changed here, it holds until the
  // loader brings the same value back.
  const [dockChoice, setDockChoice] = useState<boolean | null>(null);
  const dockShown = !!chat && (dockChoice ?? chatDock);
  const wide = useMediaQuery(DOCK_QUERY);
  const docked = wide && dockShown;
  const overlayOpen = chatOpen && !docked;

  // Mounted on first open (or once docked), then kept — see ChatDrawer.
  const [chatMounted, setChatMounted] = useState(false);
  if ((chatOpen || docked) && !chatMounted) setChatMounted(true);
  const chatToggleRef = useRef<HTMLButtonElement>(null);

  function openChat() {
    void navigate(
      { pathname: location.pathname, search: location.search, hash: "chat" },
      { state: { chatPushed: true, keepScroll: true }, preventScrollReset: true },
    );
  }

  // Back over the entry we pushed, so closing leaves no stray `#chat` behind
  // for the next "back" to land on. Opened from a link instead, there is no
  // entry of ours to go back over — drop the hash in place.
  const chatPushed = (location.state as { chatPushed?: boolean } | null)?.chatPushed === true;
  const closeChat = useCallback(() => {
    if (chatPushed) void navigate(-1);
    else
      void navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, preventScrollReset: true, state: { keepScroll: true } },
      );
  }, [chatPushed, navigate, location.pathname, location.search]);

  // Focus goes back to the toggle on close — after the commit: until then the
  // page around it is still inert and refuses focus.
  const wasChatOpen = useRef(false);
  useEffect(() => {
    if (wasChatOpen.current && !overlayOpen) {
      chatToggleRef.current?.focus();
      setChatOpenOnLoad(false);
    }
    wasChatOpen.current = overlayOpen;
  }, [overlayOpen]);

  // The page behind the open drawer does not scroll along. Hiding the overflow
  // takes a classic scrollbar with it, and the page would widen by its width;
  // padding in its place keeps everything where it was. Zero where there is
  // nothing to make up for — a page too short to scroll, overlay scrollbars
  // as on macOS and phones.
  useEffect(() => {
    if (!overlayOpen) return;
    const root = document.documentElement;
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
    return () => {
      root.style.overflow = "";
      root.style.paddingRight = "";
    };
  }, [overlayOpen]);

  // Docked, the chat is a full-height column at the window's right edge, and
  // the screen becomes two panes side by side: the page with its header on
  // the left, the chat with its own 56px title row on the right — the two
  // bottom borders meet as one line. The header ends where the chat begins
  // (a margin, so its background does not run under the chat), and so does the
  // page. Each pane scrolls on its own: were it the window, the page's
  // scrollbar would sit at the far right, next to the chat's. The header
  // reserves the width of the page's scrollbar, so both centre on one axis
  // (scrollbar-gutter is Baseline only since 2024-12 — without it they are off
  // by half a scrollbar). (A centred content-and-chat pair below a full-width header was
  // tried first: on a laptop-wide window the space it left right of the chat
  // read as a deliberate gap.)
  const dockPage = dockShown && "dock:h-dvh";
  const dockHeader =
    dockShown && "dock:mr-96 dock:shrink-0 dock:overflow-hidden dock:[scrollbar-gutter:stable]";
  const dockMain =
    dockShown &&
    "dock:relative dock:mr-96 dock:min-h-0 dock:flex-1 dock:overflow-y-auto dock:[scrollbar-gutter:stable] dock:[--sticky-top:0px]";
  const { mainRef, rememberScroll } = useContentScroll(docked);

  // The 💬 button: on wide screens it shows and hides the column, below that
  // it opens and closes the drawer.
  function toggleChat() {
    if (wide && !chatOpen) {
      rememberScroll();
      setDockChoice(!dockShown);
      storeDockShown(!dockShown);
    } else if (chatOpen) closeChat();
    else openChat();
  }

  const shell = (
    <>
      <NavigationProgress />
      <div className={cx("flex min-h-svh flex-col", dockPage)} inert={overlayOpen}>
        <header
          className={cx("border-subtle bg-surface sticky top-0 z-10 h-14 border-b", dockHeader)}
        >
          {/* Equal side columns keep the nav centred on the page. The right
              cluster (chat, user menu) needs about 390px for that; below xs
              the sides size to their content and the nav centres in what is
              left. Below 360px the nav items close up, the user menu drops
              its chevron, and the header gives up its left padding — the
              logo link's own padding is margin enough there. */}
          <div
            className={cx(
              "xs:px-4 max-xs:grid-cols-[auto_1fr_auto] mx-auto grid h-full max-w-4xl grid-cols-[1fr_auto_1fr] items-center px-2 max-[360px]:pl-0",
            )}
          >
            {/* Left: home link */}
            <div className="col-start-1 flex items-center">
              <Link
                to="/"
                prefetch="intent"
                className="focus-visible:ring-accent flex items-center gap-2 rounded-sm px-1 pb-0.5 outline-none focus-visible:ring-2 max-[360px]:focus-visible:ring-inset"
              >
                <span className="text-brand size-8">
                  <Logo />
                </span>
                <span className="hidden pr-2 text-sm font-semibold tracking-tight sm:block">
                  runde.tips
                </span>
              </Link>
            </div>
            {/* Center: nav — always visible */}
            <nav className="col-start-2 flex h-full items-center justify-center gap-1 max-[360px]:gap-0">
              {navItems.map((item) => (
                <PublicNavLink
                  key={item.label}
                  to={`${basePath}${item.to}`}
                  isActive={isInSection(pathname, basePath, item.section)}
                >
                  {item.label}
                </PublicNavLink>
              ))}
            </nav>
            {/* Right: chat, scheme (logged out), user. Below 360px the three
                32px buttons of a reader without a login close up, or the
                row would outgrow a 320px screen by a few pixels. */}
            <div className="col-start-3 flex items-center justify-end gap-1 max-[360px]:gap-0">
              {chat && (
                <ChatToggle
                  ref={chatToggleRef}
                  open={overlayOpen || docked}
                  onToggle={toggleChat}
                />
              )}
              {/* Logged out only — logged in, it is an entry in the user
                  menu. Same 32px square as its neighbours: the icon variant's
                  padding trick would paint a 44px hover and focus box. */}
              {!user && <ColorSchemeToggle className="m-0 size-8 p-0" />}
              <UserArea user={user} />
            </div>
          </div>
        </header>
        {/* --sticky-top: where the visible page begins, for whatever sticks
            or scrolls there — below the header, which overlaps the page while
            the window scrolls, but not a pane of its own. */}
        <main
          ref={mainRef}
          tabIndex={-1}
          className={cx("xs:px-4 outline-none [--sticky-top:3.5rem]", dockMain)}
        >
          {children}
        </main>
      </div>
      {chat && (
        <ChatDrawer
          open={chatOpen || docked}
          docked={docked}
          dockable={dockShown}
          instant={chatOpenOnLoad}
          mounted={chatMounted}
          onClose={closeChat}
        />
      )}
    </>
  );

  // The chat's data — connection, messages, read state — for the header's
  // badge and the panel alike, from the first page view on. Keyed by the
  // user: logging in, out, or as someone else starts afresh.
  if (!chat) return shell;
  return (
    <ChatProvider
      key={user?.id ?? "reader"}
      currentUserId={user?.id ?? null}
      canWrite={chat.canWrite}
      initialLastReadId={chat.lastReadId}
      initialUnread={chat.unread}
    >
      {shell}
    </ChatProvider>
  );
}

const DOCK_QUERY = "(min-width: 85rem)";

/** A media query as state — false on the server and through hydration. */
function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
