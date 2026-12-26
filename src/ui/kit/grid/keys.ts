// The keyboard of the grid: the pure map (keyboard.ts) says what a key
// means, this applies it to the selection, the editor and the cells.
import type { TargetedKeyboardEvent } from 'preact';
import { editableState } from './edits';
import { gridKeyAction } from './keyboard';
import { activeCellState, clearSelection, fillByKey, fillSelectionWith, isBlankCell, isBlockSelected } from './ops';
import type { GridRuntime } from './runtime';
import {
  dataEdge, extendTo, jumpTo, moveBy, selectAll, selectCell, selectColumns, selectedRows, selectRows, stepWithin, tabFrom, type Selection,
} from './selection';

/** The page coordinates of the active cell: where a menu asked from the keyboard opens. */
function activeCellPoint<R>(rt: GridRuntime<R>): { x: number; y: number } {
  const { row, col } = rt.selection.anchor;
  const cell = rt.scroller()?.querySelector(`td[data-r="${row}"][data-c="${col}"]`)?.getBoundingClientRect();
  const fallback = rt.scroller()?.getBoundingClientRect();
  return cell ? { x: cell.left + 12, y: cell.bottom - 4 } : { x: (fallback?.left ?? 0) + 40, y: (fallback?.top ?? 0) + 40 };
}

function toggleActive<R>(rt: GridRuntime<R>): void {
  const { model, selection } = rt;
  const group = model.groupAt(selection.anchor.row);
  if (group) {
    rt.toggleGroup(group.key);
    return;
  }
  const row = model.rowAt(selection.anchor.row);
  const column = model.columns[selection.anchor.col];
  if (row === undefined || !column) return;
  // Space checks a box or opens a list; anywhere else it selects the row.
  if (rt.writable && (column.kind === 'bool' || column.choices) && editableState(column, row) === true) rt.startEdit(selection.anchor);
  else rt.setSelection(selectRows(selection, selection.anchor.row, model.bounds, 'replace'));
}

export function handleGridKey<R>(rt: GridRuntime<R>, event: TargetedKeyboardEvent<HTMLDivElement>): void {
  if (event.defaultPrevented || event.isComposing || (event.target as HTMLElement).closest('[data-grid-ignore]')) return;
  const action = gridKeyAction(event, { editing: rt.editing !== null, leaving: rt.leaving.current });
  // Escape on a cell stays the key of the layer above (a drawer closes on it): the grid only lets the next Tab go.
  // Shift alone comes before a Shift+Tab: it is no gesture of its own.
  if (event.key !== 'Shift') rt.leaving.current = event.key === 'Escape' && rt.editing === null;
  if (rt.leaving.current && event.key === 'Escape') rt.announce(rt.t('grid.leaving'));
  if (!action) return;
  const { model, selection } = rt;
  const bounds = model.bounds;
  // Before the first click the grid has no active cell: a key gives it one.
  const current: Selection = rt.hasSelection ? selection : selectCell({ row: 0, col: 0 });
  const some = bounds.rows > 0 && bounds.cols > 0;
  switch (action.type) {
    case 'move': rt.setSelection(moveBy(current, action.dRow, action.dCol, bounds, action.extend)); break;
    case 'edge': {
      const from = action.extend ? current.focus : current.anchor;
      const to = dataEdge(from, action.dRow, action.dCol, bounds, (row, col) => isBlankCell(rt, row, col));
      rt.setSelection(action.extend ? extendTo(current, to) : selectCell(to));
      break;
    }
    case 'jump': {
      const next = jumpTo(current, action.to, bounds, action.extend, rt.pageRows, rt.pageCols);
      rt.setSelection(next);
      // Home on a frozen column brings the scrolling columns back to their start (End: to their end), as panes do in a spreadsheet.
      const scroller = rt.scroller();
      if (scroller && next.focus.col < model.leftCount && current.focus.col >= model.leftCount) scroller.scrollLeft = 0;
      if (scroller && next.focus.col >= model.leftCount + model.centerCount && current.focus.col < model.leftCount + model.centerCount) scroller.scrollLeft = scroller.scrollWidth;
      break;
    }
    case 'tab': {
      if (isBlockSelected(rt)) {
        rt.setSelection(stepWithin(current, action.backwards ? 'left' : 'right', bounds));
        break;
      }
      const next = tabFrom(current.anchor, bounds, action.backwards);
      // At the ends, Tab leaves the grid as in any other control.
      if (!next || !rt.hasSelection) return;
      rt.setSelection(selectCell(next));
      break;
    }
    case 'enter': if (some) rt.setSelection(stepWithin(current, action.backwards ? 'up' : 'down', bounds)); break;
    case 'edit': {
      if (!rt.hasSelection || !some) break;
      const state = activeCellState(rt);
      if (state === true) rt.startEdit(selection.anchor, action.replaceWith);
      else rt.say(state);
      break;
    }
    case 'toggle': if (rt.hasSelection) toggleActive(rt); break;
    case 'selectRow': if (some) rt.setSelection(selectRows(current, current.anchor.row, bounds, 'replace')); break;
    case 'selectColumn': if (some) rt.setSelection(selectColumns(current, current.anchor.col, bounds, 'replace', current.anchor.row)); break;
    case 'selectAll': {
      if (!some) break;
      const all = selectAll(bounds);
      // The active cell stays where it is: Ctrl+A then typing writes there.
      rt.setSelection(rt.hasSelection ? { ...all, anchor: current.anchor } : all);
      break;
    }
    case 'clear': clearSelection(rt, 'clear'); break;
    case 'commit': {
      const from = rt.editing ? { row: rt.editing.row, col: rt.editing.col } : selection.anchor;
      if (action.then === 'stay') {
        // Ctrl+Enter: what was typed goes into every selected cell.
        rt.commitEdit(undefined, isBlockSelected(rt));
        break;
      }
      if (!rt.commitEdit()) break;
      rt.setSelection(stepWithin(isBlockSelected(rt) ? selection : selectCell(from), action.then, bounds));
      break;
    }
    case 'cancel': rt.stopEdit(); break;
    case 'fill': fillByKey(rt, action.direction); break;
    case 'fillSelection': if (isBlockSelected(rt)) fillSelectionWith(rt); break;
    case 'find':
      if (!model.features.find) return;
      rt.openFind();
      break;
    case 'openList': {
      if (!rt.hasSelection) break;
      const column = model.columns[selection.anchor.col];
      const row = model.rowAt(selection.anchor.row);
      if (!column) break;
      if (rt.writable && row !== undefined && column.choices && editableState(column, row) === true) rt.startEdit(selection.anchor);
      else if (rt.props.filterable !== false && column.filterable !== false) rt.openFilter(column.id);
      break;
    }
    case 'menu': {
      if (!rt.hasSelection || !rt.props.menuItems) return;
      const rowIds = selectedRows(selection).map((index) => (model.rowAt(index) !== undefined ? model.idAt(index) : null)).filter((id): id is string => id !== null);
      rt.openMenu(activeCellPoint(rt), { rowIds, columnId: model.columns[selection.anchor.col]?.id ?? null });
      break;
    }
    // Copy and cut are answered by the clipboard events of the browser.
    case 'copy': case 'cut': return;
  }
  event.preventDefault();
}
