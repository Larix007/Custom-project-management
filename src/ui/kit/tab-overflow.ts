// Which tabs of a row do not show whole in the room it has (F-APP-39). Pure.

export interface TabBox {
  id: string;
  /** Its edges, in the same reference as the row's. */
  left: number;
  right: number;
}

/** A pixel of rounding does not make a tab a hidden one. */
const SLACK = 2;

/** The tabs cut by an edge of the row or beyond it, in their order: the menu at its end offers them. */
export const hiddenTabs = (row: { left: number; right: number }, tabs: readonly TabBox[]): string[] =>
  tabs.filter((tab) => tab.left < row.left - SLACK || tab.right > row.right + SLACK).map((tab) => tab.id);

/** How far the row scrolls for a tab to show whole; 0 when it already does. */
export function scrollToShow(row: { left: number; right: number }, tab: TabBox): number {
  if (tab.left < row.left - SLACK) return tab.left - row.left;
  if (tab.right > row.right + SLACK) return Math.min(tab.right - row.right, tab.left - row.left);
  return 0;
}
