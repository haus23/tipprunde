/** Long enough for the popover to find its size and a phone's keyboard to open. */
const SETTLE_MS = 1000;

/**
 * Ref for the current item of a menu in a popover: scrolls the menu so that
 * the item sits in its middle when it opens. Needs `relative` on the menu.
 *
 * The menu's height is not final when the item appears: the popover is
 * limited only once it is positioned, and again when the search field's focus
 * opens a phone's keyboard. So it centers again on every resize, for a moment
 * — after that the list is the reader's, and filtering it resizes it too.
 *
 * Offsets rather than `scrollIntoView`, which would scroll the page along and
 * measure the popover mid-way through its opening scale.
 */
export function centerInMenu(item: Element | null) {
  if (!(item instanceof HTMLElement)) return;
  const menu = item.offsetParent;
  if (!menu) return;
  const observer = new ResizeObserver(() => {
    menu.scrollTop = item.offsetTop - (menu.clientHeight - item.offsetHeight) / 2;
  });
  observer.observe(menu);
  const timeout = setTimeout(() => observer.disconnect(), SETTLE_MS);
  return () => {
    clearTimeout(timeout);
    observer.disconnect();
  };
}
