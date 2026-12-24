// Who a clipboard event is for. The event itself cannot say: the browser
// sends copy, cut and paste to the node that holds the text caret, and once a
// cell editor closes it parks that caret in the nearest text field (the "add"
// line), although the focus is back on the cells. The focus says it.
// Pure: read by the component, tested under Node with plain objects.

/** The part of an element the rule reads. */
export interface FocusNode {
  contains(other: never): boolean;
  closest(selector: string): unknown;
}

/** The zones of the grid that keep their own keys and clipboard: the "add" line, the find box, the reports. */
export const GRID_IGNORE = '[data-grid-ignore]';

/**
 * True when copy, cut and paste act on the selected cells: the focus is on
 * the grid itself, or on something inside it that is not one of its own text
 * zones. Elsewhere (a field of the "add" line, a field outside the grid) the
 * browser does what it always does.
 */
export function clipboardIsForCells<N extends FocusNode>(grid: N | null, focused: N | null): boolean {
  if (!grid || !focused) return false;
  if (focused === grid) return true;
  return grid.contains(focused as never) && !focused.closest(GRID_IGNORE);
}
