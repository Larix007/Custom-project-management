// F-APP-39: F6 goes from one part of the window to the next, as in a desktop
// application: the navigation, the top bar, the tabs of the page, its tables,
// an open drawer. The way out of a grid whose Tab goes from cell to cell.

/** The parts, in the order of the page; a part inside another one listed comes after it. */
const PANES = '.rail, .topbar, .page__actions, .page__tabs, [role="grid"], .drawer';
const FOCUSABLE = 'a[href], button:not([tabindex="-1"]), input, select, textarea, [tabindex="0"]';

/** The index of the part that follows (`step` 1) or precedes (-1) the one that holds the focus; the first or the last without any. */
export function nextPane(holds: readonly boolean[], step: 1 | -1): number {
  if (holds.length === 0) return -1;
  // The innermost part holding the focus: a table inside a drawer rather than the drawer.
  const at = holds.lastIndexOf(true);
  if (at < 0) return step > 0 ? 0 : holds.length - 1;
  return (at + step + holds.length) % holds.length;
}

const isShown = (element: Element): boolean => (element as HTMLElement).getClientRects().length > 0;

export function focusPane(step: 1 | -1): void {
  const targetOf = (pane: Element): HTMLElement | null => (pane.matches('[role="grid"]') ? pane as HTMLElement
    : Array.from(pane.querySelectorAll<HTMLElement>(FOCUSABLE)).find((element) => isShown(element) && element.tabIndex >= 0) ?? null);
  const panes = Array.from(document.querySelectorAll(PANES)).filter((pane) => isShown(pane) && targetOf(pane) !== null);
  const index = nextPane(panes.map((pane) => pane.contains(document.activeElement)), step);
  if (index >= 0) targetOf(panes[index]!)?.focus();
}
