// The pointer in the body of the grid: click and drag to select ranges
// (Shift extends, Ctrl adds), the gutter for whole rows, the fill handle
// dragged or double-clicked, the double click that edits, the context menu.
// A drag that reaches an edge of the grid scrolls it.
import type { TargetedMouseEvent } from 'preact';
import { fillFromDrag, type FillPlan } from './fill-plan';
import { activeCellState, applyFill, fillSource, fillToEnd } from './ops';
import type { GridRuntime } from './runtime';
import { addCell, extendTo, isRowSelected, selectCell, selectedRows, selectRows, unselectRow, type Cell } from './selection';

const EDGE = 28;
const SCROLL_STEP = 24;

/** The cell an event happened in; column -1 is the gutter of its row. */
export function cellOf(target: EventTarget | null): Cell | null {
  const td = (target as HTMLElement | null)?.closest?.<HTMLElement>('td[data-r]');
  if (!td) return null;
  return { row: Number(td.dataset.r), col: td.dataset.c === undefined ? -1 : Number(td.dataset.c) };
}

export interface DragEdges {
  /** What the sticky header, the frozen rows and the frozen columns cover on each side of the scrolling area. */
  top: number;
  left: number;
  right: number;
  bottom: number;
}

/**
 * Follows the pointer until the button is released: `onCell` receives the
 * cell under it each time it changes, and the grid scrolls while the pointer
 * is at an edge or beyond.
 */
export function trackDrag(scroller: HTMLElement, edges: DragEdges, onCell: (cell: Cell) => void, onEnd: () => void): void {
  let point: { x: number; y: number } | null = null;
  let last = '';
  let frame = 0;
  const probe = (): void => {
    if (!point) return;
    const box = scroller.getBoundingClientRect();
    // Beyond the grid the nearest cell inside it counts.
    const x = Math.max(box.left + 2, Math.min(point.x, box.right - 2));
    const y = Math.max(box.top + edges.top + 2, Math.min(point.y, box.bottom - edges.bottom - 2));
    const cell = cellOf(document.elementFromPoint(x, y));
    if (!cell || cell.col < 0) return;
    const key = `${cell.row}:${cell.col}`;
    if (key === last) return;
    last = key;
    onCell(cell);
  };
  const tick = (): void => {
    frame = 0;
    if (!point) return;
    const box = scroller.getBoundingClientRect();
    const dy = point.y > box.bottom - edges.bottom - EDGE ? SCROLL_STEP : point.y < box.top + edges.top + EDGE ? -SCROLL_STEP : 0;
    const dx = point.x > box.right - edges.right - EDGE ? SCROLL_STEP : point.x < box.left + edges.left + EDGE ? -SCROLL_STEP : 0;
    const before = { top: scroller.scrollTop, left: scroller.scrollLeft };
    if (dy !== 0) scroller.scrollTop += dy;
    if (dx !== 0) scroller.scrollLeft += dx;
    if (scroller.scrollTop !== before.top || scroller.scrollLeft !== before.left) {
      probe();
      frame = requestAnimationFrame(tick);
    }
  };
  const move = (event: MouseEvent): void => {
    point = { x: event.clientX, y: event.clientY };
    probe();
    if (frame === 0) frame = requestAnimationFrame(tick);
  };
  const stop = (): void => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', stop);
    if (frame !== 0) cancelAnimationFrame(frame);
    point = null;
    onEnd();
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', stop);
}

export interface PointerState {
  /** A drag is going on: focus events must not move the selection. */
  dragging: boolean;
}

function dragEdges<R>(rt: GridRuntime<R>): DragEdges {
  const { metrics, view } = rt.model;
  return {
    top: metrics.headerHeight + Math.min(view.frozenRows, rt.model.bounds.rows) * metrics.rowHeight,
    left: metrics.leftWidth, right: metrics.rightWidth, bottom: rt.props.addRow ? metrics.rowHeight : 0,
  };
}

function toggleRow<R>(rt: GridRuntime<R>, row: number, extend: boolean): void {
  const { selection, model } = rt;
  if (isRowSelected(selection, row, model.bounds)) rt.setSelection(unselectRow(selection, row));
  else rt.setSelection(selectRows(selection, row, model.bounds, extend && rt.hasSelection ? 'extend' : 'add'));
}

function startFillDrag<R>(rt: GridRuntime<R>, state: PointerState, latest: () => GridRuntime<R>): void {
  const source = fillSource(rt);
  const scroller = rt.scroller();
  if (!source || !scroller) return;
  let plan: FillPlan | null = null;
  state.dragging = true;
  trackDrag(scroller, dragEdges(rt), (cell) => {
    plan = fillFromDrag(source, cell, latest().model.bounds);
    latest().setFillPreview(plan?.target ?? null);
  }, () => {
    state.dragging = false;
    const now = latest();
    now.setFillPreview(null);
    if (plan) applyFill(now, plan);
  });
}

/**
 * `latest` gives the runtime of the last render: a drag outlives the render
 * it started in.
 */
export function onBodyMouseDown<R>(rt: GridRuntime<R>, state: PointerState, latest: () => GridRuntime<R>, event: TargetedMouseEvent<HTMLElement>): void {
  const target = event.target as HTMLElement;
  if (event.button !== 0 || target.closest('[data-grid-ignore], [data-grid-editor], .grid__actions')) return;
  if (target.closest('[data-fill-handle]')) {
    event.preventDefault();
    rt.focus();
    startFillDrag(rt, state, latest);
    return;
  }
  const cell = cellOf(target);
  if (!cell) return;
  if (rt.editing && !rt.commitEdit()) {
    event.preventDefault();
    return;
  }
  const { selection, model } = rt;
  const toggle = target.closest<HTMLElement>('[data-group-toggle]');
  if (toggle) {
    rt.setSelection(selectCell({ row: cell.row, col: Math.max(0, cell.col) }));
    rt.toggleGroup(toggle.dataset.groupToggle ?? '');
    event.preventDefault();
    rt.focus();
    return;
  }
  const additive = event.ctrlKey || event.metaKey;
  if (cell.col < 0) {
    // The gutter selects whole rows; its check box toggles one row. The focus first: a grid that takes it with no
    // selection makes its first cell the active one, and the row clicked must be what stays selected.
    event.preventDefault();
    rt.focus();
    if (target.matches('input')) toggleRow(rt, cell.row, event.shiftKey);
    else rt.setSelection(selectRows(selection, cell.row, model.bounds, event.shiftKey && rt.hasSelection ? 'extend' : additive ? 'add' : 'replace'));
    return;
  }
  if (event.shiftKey && rt.hasSelection) rt.setSelection(extendTo(selection, cell));
  else rt.setSelection(additive ? addCell(selection, cell) : selectCell(cell));
  const scroller = rt.scroller();
  if (scroller) {
    state.dragging = true;
    trackDrag(scroller, dragEdges(rt), (over) => {
      const now = latest();
      if (over.row !== now.selection.focus.row || over.col !== now.selection.focus.col) now.setSelection(extendTo(now.selection, over));
    }, () => {
      state.dragging = false;
    });
  }
  if (target.matches('input[data-bool]')) {
    if (rt.writable) rt.startEdit(cell);
    event.preventDefault();
    rt.focus();
  }
}

export function onBodyDoubleClick<R>(rt: GridRuntime<R>, event: TargetedMouseEvent<HTMLElement>): void {
  const target = event.target as HTMLElement;
  if (target.closest('[data-grid-editor], [data-grid-ignore], .grid__actions')) return;
  if (target.closest('[data-fill-handle]')) {
    fillToEnd(rt);
    return;
  }
  const cell = cellOf(target);
  if (!cell || cell.col < 0) return;
  const group = rt.model.groupAt(cell.row);
  if (group) {
    rt.toggleGroup(group.key);
    return;
  }
  const row = rt.model.rowAt(cell.row);
  if (row === undefined) return;
  const state = activeCellState({ ...rt, selection: selectCell(cell) });
  if (state === true) rt.startEdit(cell);
  // A cell that cannot be edited opens its record when the screen has one to open, else says why.
  else if (rt.props.onOpenRow) rt.props.onOpenRow(row);
  else rt.say(state);
}

export function onBodyContextMenu<R>(rt: GridRuntime<R>, event: TargetedMouseEvent<HTMLElement>): void {
  const cell = cellOf(event.target);
  if (!rt.props.menuItems || !cell || (event.target as HTMLElement).closest('[data-grid-editor]')) return;
  event.preventDefault();
  const { model } = rt;
  let current = rt.selection;
  const inside = rt.hasSelection && (cell.col < 0 ? selectedRows(current).includes(cell.row)
    : current.ranges.some((range) => cell.row >= range.top && cell.row <= range.bottom && cell.col >= range.left && cell.col <= range.right));
  if (!inside) {
    current = cell.col < 0 ? selectRows(current, cell.row, model.bounds, 'replace') : selectCell(cell);
    rt.setSelection(current);
  }
  rt.focus();
  const rowIds = selectedRows(current).map((index) => (model.rowAt(index) !== undefined ? model.idAt(index) : null)).filter((id): id is string => id !== null);
  rt.openMenu({ x: event.clientX, y: event.clientY }, { rowIds, columnId: cell.col < 0 ? null : model.columns[cell.col]?.id ?? null });
}
