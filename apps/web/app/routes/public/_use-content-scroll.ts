import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router";

const STORAGE_KEY = "content-scroll";

/** Scroll position per history entry — page and pane alike, see below. */
let positions: Map<string, number> | undefined;

function getPositions() {
  if (!positions) {
    positions = new Map();
    try {
      positions = new Map(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]"));
    } catch {
      // No storage, or nothing usable in it — start empty.
    }
  }
  return positions;
}

/**
 * Scrolling of `<main>` while it is a pane of its own, beside the docked chat.
 * React Router's `<ScrollRestoration>` only knows the window, so the pane gets
 * the same rules here: a new page starts at its top or at its hash, going back
 * returns to where you were. `state: { keepScroll: true }` is the pane's
 * `preventScrollReset`, which the router does not pass on.
 *
 * Without the pane the window scrolls and the router does its job; this only
 * notes the position, so docking and undocking the chat keeps the place.
 */
export function useContentScroll(pane: boolean) {
  const mainRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const keyRef = useRef(location.key);
  const seenLocation = useRef(location);
  const wasPane = useRef(false);

  // A new page. Declared first: the effects below read the new key.
  useLayoutEffect(() => {
    keyRef.current = location.key;
    const main = mainRef.current;
    if (seenLocation.current === location) return;
    seenLocation.current = location;
    if (!pane || !main) return;

    const saved = getPositions().get(location.key);
    const keepScroll = (location.state as { keepScroll?: boolean } | null)?.keepScroll === true;
    const target = location.hash
      ? document.getElementById(decodeURIComponent(location.hash.slice(1)))
      : null;
    if (saved !== undefined) main.scrollTop = saved;
    else if (target) target.scrollIntoView();
    else if (!keepScroll) main.scrollTop = 0;

    if (!keepScroll) focusPane(main);
  }, [location, pane]);

  // Docked or undocked: the other scroller takes over the position.
  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main || wasPane.current === pane) return;
    wasPane.current = pane;
    const position = getPositions().get(keyRef.current) ?? 0;
    if (!pane) window.scrollTo(0, position);
    else {
      // Right after a page load the browser may already have scrolled to the
      // hash, or the reader by hand.
      if (main.scrollTop === 0) main.scrollTop = position;
      if (document.activeElement === document.body) focusPane(main);
    }
  }, [pane]);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const scroller = pane ? main : window;
    const onScroll = () =>
      getPositions().set(keyRef.current, pane ? main.scrollTop : window.scrollY);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [pane]);

  useEffect(() => {
    function save() {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...getPositions()]));
      } catch {
        // Only costs the position after a reload.
      }
    }
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, []);

  /** Notes the position at once — for right before the scroller changes. */
  function rememberScroll() {
    const main = mainRef.current;
    if (main) getPositions().set(keyRef.current, pane ? main.scrollTop : window.scrollY);
  }

  return { mainRef, rememberScroll };
}

/**
 * Space and Page Down scroll whatever holds the focus. The document itself no
 * longer scrolls, so on a fresh page that has to be the pane — unless the
 * reader is busy in the chat.
 */
function focusPane(main: HTMLElement) {
  const active = document.activeElement;
  if (main.contains(active) || active?.closest("#chat-panel")) return;
  main.focus({ preventScroll: true });
}
