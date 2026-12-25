// Keeps the grid and its surroundings in step: the active cell follows its
// record when the rows change, the caller hears which rows are selected and
// what the view shows, and the moving end of the selection stays in sight.
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { scrollToColumn, scrollToRow } from './layout';
import type { GridRuntime } from './runtime';
import { clampSelection, isFullColumn, isFullRow, selectCell, selectedRows, type Selection } from './selection';

export function useGridSync<R>(
  rt: GridRuntime<R>, container: RefObject<HTMLDivElement | null>, anchorId: { current: string | null },
  setSelectionState: (selection: Selection) => void, shownRows: number,
): void {
  const { model, selection, props } = rt;
  const { display, bounds, metrics } = model;
  const reported = useRef('');
  const indexOf = (id: string): number => {
    for (let index = 0; index < display.length; index++) if (model.idAt(index) === id) return index;
    return -1;
  };

  // The rows or the columns changed (data written, filter, sort, grouping): the active cell follows its record.
  useEffect(() => {
    if (!rt.hasSelection) return;
    const id = anchorId.current;
    const index = id === null ? -1 : model.idAt(selection.anchor.row) === id ? selection.anchor.row : indexOf(id);
    const fits = selection.ranges.every((range) => range.top < bounds.rows && range.left < bounds.cols) && selection.anchor.col < bounds.cols;
    if (index >= 0 && index !== selection.anchor.row) setSelectionState(selectCell({ row: index, col: Math.min(selection.anchor.col, Math.max(0, bounds.cols - 1)) }));
    else if (index < 0 || !fits) rt.setSelection(clampSelection(selection, bounds));
  }, [display, bounds.cols]);

  // The active row moved from outside (previous / next of a drawer).
  useEffect(() => {
    const wanted = props.activeRowId;
    if (wanted === undefined || wanted === null || wanted === anchorId.current) return;
    const index = indexOf(wanted);
    if (index >= 0) rt.setSelection(selectCell({ row: index, col: rt.hasSelection ? selection.anchor.col : 0 }));
  }, [props.activeRowId, display]);

  // The active cell moved from outside (a record shown from another view): once per request.
  const shownToken = useRef<number | null>(null);
  useEffect(() => {
    const wanted = props.activeCell;
    if (!wanted || shownToken.current === wanted.token) return;
    shownToken.current = wanted.token;
    const row = indexOf(wanted.rowId);
    const col = model.columns.findIndex((column) => column.id === wanted.columnId);
    if (row < 0 || col < 0) { wanted.onMissing?.(row < 0 ? 'row' : 'column'); return; }
    rt.setSelection(selectCell({ row, col }));
  }, [props.activeCell?.token, display, bounds.cols]);

  // Tell the caller which rows are selected, only when that changes; at once, so that a key pressed
  // right after a click acts on what the screen shows.
  useLayoutEffect(() => {
    const ids: string[] = [];
    if (rt.hasSelection) {
      for (const index of selectedRows(selection)) {
        if (model.rowAt(index) !== undefined) ids.push(model.idAt(index)!);
      }
    }
    const active = rt.hasSelection && model.rowAt(selection.anchor.row) !== undefined ? model.idAt(selection.anchor.row) : null;
    const signature = `${active ?? ''}\u0001${ids.join('\u0001')}`;
    if (signature === reported.current) return;
    reported.current = signature;
    props.onSelectionChange?.(ids, active);
  }, [selection, display]);

  // The active cell, told only when it moves (a row or a column further).
  const reportedCell = useRef('');
  useLayoutEffect(() => {
    if (!props.onActiveCellChange) return;
    const rowId = rt.hasSelection && model.rowAt(selection.anchor.row) !== undefined ? model.idAt(selection.anchor.row) ?? null : null;
    const columnId = rowId !== null ? model.columns[selection.anchor.col]?.id ?? null : null;
    const signature = `${rowId ?? ''}\u0001${columnId ?? ''}`;
    if (signature === reportedCell.current) return;
    reportedCell.current = signature;
    props.onActiveCellChange(rowId, columnId);
  }, [selection, display]);

  useEffect(() => {
    props.onViewChange?.({ shown: shownRows, total: props.rows.length, filtered: model.filtered, sorted: model.view.sort.length > 0 });
  }, [shownRows, props.rows.length, model.filtered, model.view.sort.length]);

  // Keep the moving end of the selection in view: under the header and the frozen rows, between the frozen columns.
  useEffect(() => {
    const element = container.current;
    if (!element || !rt.hasSelection) return;
    const frozenRows = Math.min(model.view.frozenRows, bounds.rows);
    const { row, col } = selection.focus;
    // A whole row, a whole column or everything selected: the view stays where it is, as in a spreadsheet.
    const last = selection.ranges[selection.ranges.length - 1];
    const wholeColumns = last !== undefined && bounds.rows > 1 && isFullColumn(last, bounds);
    const wholeRows = last !== undefined && bounds.cols > 1 && isFullRow(last, bounds);
    if (row >= frozenRows && !wholeColumns) {
      const top = scrollToRow(
        row - frozenRows, element.scrollTop, element.clientHeight, metrics.rowHeight,
        metrics.headerHeight + frozenRows * metrics.rowHeight, props.addRow ? metrics.rowHeight : 0,
      );
      if (top !== null) element.scrollTop = top;
    }
    const at = col - model.leftCount;
    if (wholeRows || at < 0 || at >= model.centerCount) return;
    const left = metrics.centerOffsets[at] ?? 0;
    const target = scrollToColumn(left, (metrics.centerOffsets[at + 1] ?? left) - left, element.scrollLeft, element.clientWidth - metrics.leftWidth - metrics.rightWidth);
    if (target !== null) element.scrollLeft = target;
  }, [selection.focus.row, selection.focus.col]);
}
