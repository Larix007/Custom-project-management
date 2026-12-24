// The one grid of the application (architecture § 8 bis B): virtualised rows,
// frozen first columns, header bands, keyboard navigation, in-place editing,
// multi-range selection, paste of blocks, column filters and sort, an inline
// "add" row and actions on the row. Generic: columns and rows come from the caller.
import type { JSX, TargetedClipboardEvent, TargetedKeyboardEvent, TargetedMouseEvent } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isNumericKind } from '../../../core/records/entry';
import { useT } from '../context';
import { Popover } from '../Popover';
import { boundedLines } from '../notify-rules';
import { copyBlock, parseClipboard, planPaste, toClipboard } from './clipboard';
import { buildEdits, cellText, editableState, type EditRequest } from './edits';
import {
  applyFilters, distinctValues, isFilterActive, sortRows, toggleSort, withFilter, type CellAccess, type ColumnFilter, type Filters,
  type GridSort,
} from './filter';
import { GridBody, type EditingCell } from './GridBody';
import { GridFilterPanel } from './GridFilterPanel';
import { BAND_HEIGHT, GridHeader, GUTTER_WIDTH, TITLE_HEIGHT } from './GridHeader';
import { GridStatus } from './GridStatus';
import { gridKeyAction } from './keyboard';
import { frozenOffsets, rowWindow, scrollToRow } from './layout';
import {
  addCell, clampSelection, extendTo, isRowSelected, jumpTo, moveBy, selectAll, selectCell, selectedCells, selectedRows,
  selectRows, tabFrom, unselectRow, type Cell, type Selection,
} from './selection';
import type { CommitKind, GridProps } from './types';
import { cellOf, revealColumn, useColumnWidths, useViewport } from './viewport';

const ACTIONS_WIDTH = 112;
const MAX_PROBLEMS_SHOWN = 8;
const NO_SELECTION: Selection = { anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 }, ranges: [] };

export function DataGrid<R>(props: GridProps<R>): JSX.Element {
  const t = useT();
  const { columns, rows, rowId } = props;
  const rowHeight = props.rowHeight ?? 34;
  const gutter = props.selectable !== false;
  const frozenCount = Math.min(props.frozenCount ?? 0, columns.length);
  const [sort, setSort] = useState<GridSort[]>([]);
  const [filters, setFilters] = useState<Filters>({});
  const [selection, setSelectionState] = useState<Selection>(NO_SELECTION);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [filterFor, setFilterFor] = useState<{ columnId: string; anchor: Element } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useViewport(container);
  const anchorId = useRef<string | null>(null);
  const dragging = useRef(false);
  const commitText = useRef<(() => string) | null>(null);
  const closing = useRef(false);
  const reported = useRef('');

  const access = useMemo<CellAccess<R>>(() => {
    const byId = new Map(columns.map((column) => [column.id, column]));
    return {
      text: (row, id) => (byId.has(id) ? cellText(byId.get(id)!, row) : ''),
      value: (row, id) => byId.get(id)?.value(row),
    };
  }, [columns]);
  const viewRows = useMemo(() => sortRows(applyFilters(rows, filters, access), sort, access), [rows, filters, sort, access]);
  const bounds = { rows: viewRows.length, cols: columns.length };
  const filtered = Object.values(filters).some(isFilterActive);
  const { colWidths, onResizeStart } = useColumnWidths(columns);
  const offsets = frozenOffsets(colWidths, frozenCount, gutter ? GUTTER_WIDTH : 0);
  const frozenWidth = (gutter ? GUTTER_WIDTH : 0) + colWidths.slice(0, frozenCount).reduce((sum, width) => sum + width, 0);
  const headerHeight = TITLE_HEIGHT + (columns.some((column) => column.band) ? BAND_HEIGHT : 0);
  const footerHeight = props.addRow ? rowHeight : 0;
  const tableWidth = (gutter ? GUTTER_WIDTH : 0) + colWidths.reduce((sum, width) => sum + width, 0) + (props.rowActions ? ACTIONS_WIDTH : 0);
  const win = rowWindow(Math.max(0, scroll.top - headerHeight), scroll.height, rowHeight, viewRows.length);

  const setSelection = (next: Selection): void => {
    anchorId.current = next.ranges.length > 0 && viewRows[next.anchor.row] ? rowId(viewRows[next.anchor.row]!) : null;
    setSelectionState(next);
  };
  const focusGrid = (): void => container.current?.focus({ preventScroll: true });

  // The rows changed (data written, filter, sort): the active cell follows its record.
  useEffect(() => {
    if (selection.ranges.length === 0) return;
    const id = anchorId.current;
    const index = id === null ? -1 : viewRows.findIndex((row) => rowId(row) === id);
    if (index >= 0 && index !== selection.anchor.row) setSelectionState(selectCell({ row: index, col: selection.anchor.col }));
    else if (index < 0) setSelection(clampSelection(selection, bounds));
  }, [viewRows]);

  // The active row moved from outside (previous / next of the drawer).
  useEffect(() => {
    const wanted = props.activeRowId;
    if (wanted === undefined || wanted === null || wanted === anchorId.current) return;
    const index = viewRows.findIndex((row) => rowId(row) === wanted);
    if (index >= 0) setSelection(selectCell({ row: index, col: selection.ranges.length > 0 ? selection.anchor.col : 0 }));
  }, [props.activeRowId, viewRows]);

  // Tell the caller which rows are selected, only when that changes; at once, so that a key pressed
  // right after a click acts on what the screen shows.
  useLayoutEffect(() => {
    const ids = selectedRows(selection).map((index) => viewRows[index]).filter((row): row is R => row !== undefined).map(rowId);
    const active = selection.ranges.length > 0 && viewRows[selection.anchor.row] ? rowId(viewRows[selection.anchor.row]!) : null;
    const signature = `${active ?? ''}\u0001${ids.join('\u0001')}`;
    if (signature === reported.current) return;
    reported.current = signature;
    props.onSelectionChange?.(ids, active);
  }, [selection, viewRows]);

  useEffect(() => {
    props.onViewChange?.({ shown: viewRows.length, total: rows.length, filtered, sorted: sort.length > 0 });
  }, [viewRows.length, rows.length, filtered, sort.length]);

  // Keep the moving end of the selection in view, under the sticky header and beside the frozen columns.
  useEffect(() => {
    const element = container.current;
    if (!element || selection.ranges.length === 0) return;
    const top = scrollToRow(selection.focus.row, element.scrollTop, element.clientHeight, rowHeight, headerHeight, footerHeight);
    if (top !== null) element.scrollTop = top;
    const col = selection.focus.col;
    if (col < frozenCount) return;
    const left = (gutter ? GUTTER_WIDTH : 0) + colWidths.slice(0, col).reduce((sum, width) => sum + width, 0);
    revealColumn(element, left, colWidths[col] ?? 0, frozenWidth, props.rowActions ? ACTIONS_WIDTH : 0);
  }, [selection.focus.row, selection.focus.col]);

  const say = (message: string): void => props.onProblem?.(message);

  /** Reads the texts, then writes what changed in one gesture. Returns true when nothing was refused. */
  const write = (requests: EditRequest<R>[], kind: CommitKind): boolean => {
    const batch = buildEdits(requests, rowId);
    if (batch.problems.length > 0) {
      const lines = boundedLines(batch.problems, MAX_PROBLEMS_SHOWN, (count) => t('grid.andMore', { count }));
      say(kind === 'paste' ? `${lines.join('\n')}\n\n${t('grid.pasteRefused')}` : lines.join('\n'));
      return false;
    }
    if (batch.edits.length > 0) {
      const refusal = props.onCommit?.(batch.edits, kind);
      if (typeof refusal === 'string' && refusal.length > 0) {
        say(refusal);
        return false;
      }
    }
    if (kind === 'paste' && batch.locked > 0) say(t('grid.pasteLocked', { count: batch.locked }));
    return true;
  };

  const startEdit = (cell: Cell, replaceWith?: string): void => {
    const row = viewRows[cell.row];
    const column = columns[cell.col];
    if (!row || !column) return;
    const state = editableState(column, row);
    if (state !== true) {
      // Enter on a cell that cannot be changed opens the record; typing says why nothing happens.
      if (replaceWith === undefined) props.onOpenRow?.(row);
      else if (state.length > 0) say(state);
      return;
    }
    if (column.kind === 'bool') {
      write([{ row, column, text: column.value(row) === true ? 'false' : 'true' }], 'toggle');
      return;
    }
    closing.current = false;
    const initial = column.editText ? column.editText(row) : cellText(column, row);
    setEditing({ row: cell.row, col: cell.col, text: replaceWith ?? initial, selectAll: replaceWith === undefined });
  };

  const stopEdit = (): void => {
    closing.current = true;
    commitText.current = null;
    setEditing(null);
    focusGrid();
  };

  /** Keeps what the editor holds; false when the entry is refused (the editor stays open on what was typed). */
  const commitEdit = (text?: string): boolean => {
    if (!editing) return true;
    const row = viewRows[editing.row];
    const column = columns[editing.col];
    if (!row || !column) {
      stopEdit();
      return true;
    }
    const kept = text ?? commitText.current?.() ?? editing.text;
    if (!write([{ row, column, text: kept }], 'edit')) return false;
    stopEdit();
    return true;
  };

  const toggleRow = (row: number, event: { shiftKey: boolean }): void => {
    if (isRowSelected(selection, row, bounds)) setSelection(unselectRow(selection, row));
    else setSelection(selectRows(selection, row, bounds, event.shiftKey && selection.ranges.length > 0 ? 'extend' : 'add'));
  };

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || (event.target as HTMLElement).closest('[data-grid-ignore]')) return;
    const action = gridKeyAction(event, { editing: editing !== null });
    if (!action) return;
    const pageRows = Math.max(1, Math.floor((scroll.height - headerHeight) / rowHeight) - 1);
    switch (action.type) {
      case 'move': setSelection(moveBy(selection, action.dRow, action.dCol, bounds, action.extend)); break;
      case 'jump': setSelection(jumpTo(selection, action.to, bounds, action.extend, pageRows)); break;
      case 'tab': {
        const next = tabFrom(selection.anchor, bounds, action.backwards);
        // At the ends, Tab leaves the grid as in any other control.
        if (!next || selection.ranges.length === 0) return;
        setSelection(selectCell(next));
        break;
      }
      case 'edit': if (selection.ranges.length > 0) startEdit(selection.anchor, action.replaceWith); break;
      case 'toggle': {
        const row = viewRows[selection.anchor.row];
        const column = columns[selection.anchor.col];
        if (!row || !column || selection.ranges.length === 0) break;
        if ((column.kind === 'bool' || column.choices) && editableState(column, row) === true) startEdit(selection.anchor);
        else toggleRow(selection.anchor.row, { shiftKey: false });
        break;
      }
      case 'selectRow': setSelection(selectRows(selection, selection.anchor.row, bounds, 'replace')); break;
      case 'selectAll': setSelection(selectAll(bounds)); break;
      case 'clear': {
        const requests = selectedCells(selection, bounds)
          .map((cell) => ({ row: viewRows[cell.row]!, column: columns[cell.col]!, text: '' }))
          .filter((request) => editableState(request.column, request.row) === true && request.column.kind !== 'bool');
        if (requests.length > 0) write(requests, 'clear');
        break;
      }
      case 'commit': {
        const from = editing ? { row: editing.row, col: editing.col } : selection.anchor;
        if (!commitEdit()) break;
        const delta = { down: [1, 0], up: [-1, 0], right: [0, 1], left: [0, -1], stay: [0, 0] }[action.then] as [number, number];
        setSelection(moveBy(selectCell(from), delta[0], delta[1], bounds, false));
        break;
      }
      case 'cancel': stopEdit(); break;
      // Copy and cut are answered by the clipboard events below.
      case 'copy': case 'cut': return;
    }
    event.preventDefault();
  };

  const onCopy = (event: TargetedClipboardEvent<HTMLDivElement>, cut: boolean): void => {
    if (editing || selection.ranges.length === 0 || (event.target as HTMLElement).closest('[data-grid-ignore]')) return;
    const block = copyBlock(selection, bounds, (row, col) => cellText(columns[col]!, viewRows[row]!));
    event.clipboardData?.setData('text/plain', toClipboard(block));
    event.preventDefault();
    if (cut) {
      write(selectedCells(selection, bounds).map((cell) => ({ row: viewRows[cell.row]!, column: columns[cell.col]!, text: '' }))
        .filter((request) => editableState(request.column, request.row) === true), 'clear');
    }
  };

  const onPaste = (event: TargetedClipboardEvent<HTMLDivElement>): void => {
    if (editing || (event.target as HTMLElement).closest('[data-grid-ignore]')) return;
    event.preventDefault();
    if (selection.ranges.length === 0) return;
    const plan = planPaste(parseClipboard(event.clipboardData?.getData('text/plain') ?? ''), selection, bounds);
    if (plan.targets.length === 0) {
      say(t('grid.pasteNothing'));
      return;
    }
    const done = write(plan.targets.map((target) => ({ row: viewRows[target.row]!, column: columns[target.col]!, text: target.text })), 'paste');
    if (done && plan.clipped > 0) say(t('grid.pasteClipped', { count: plan.clipped }));
  };

  const onMouseDown = (event: TargetedMouseEvent<HTMLTableSectionElement>): void => {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || target.closest('[data-grid-ignore], [data-grid-editor], .grid__actions')) return;
    const cell = cellOf(target);
    if (!cell) return;
    if (editing && !commitEdit()) {
      event.preventDefault();
      return;
    }
    const additive = event.ctrlKey || event.metaKey;
    if (cell.col < 0) {
      // The gutter selects whole rows; its check box toggles one row.
      if (target.matches('input')) toggleRow(cell.row, event);
      else setSelection(selectRows(selection, cell.row, bounds, event.shiftKey && selection.ranges.length > 0 ? 'extend' : additive ? 'add' : 'replace'));
      event.preventDefault();
      focusGrid();
      return;
    }
    if (event.shiftKey && selection.ranges.length > 0) setSelection(extendTo(selection, cell));
    else setSelection(additive ? addCell(selection, cell) : selectCell(cell));
    dragging.current = true;
    const stop = (): void => {
      dragging.current = false;
      window.removeEventListener('mouseup', stop);
    };
    window.addEventListener('mouseup', stop);
    if (target.matches('input[data-bool]')) {
      startEdit(cell);
      event.preventDefault();
      focusGrid();
    }
  };

  const onMouseOver = (event: TargetedMouseEvent<HTMLTableSectionElement>): void => {
    if (!dragging.current || event.buttons !== 1) return;
    const cell = cellOf(event.target);
    if (cell && cell.col >= 0 && (cell.row !== selection.focus.row || cell.col !== selection.focus.col)) setSelection(extendTo(selection, cell));
  };

  const onDblClick = (event: TargetedMouseEvent<HTMLTableSectionElement>): void => {
    const cell = cellOf(event.target);
    if (cell && cell.col >= 0 && !(event.target as HTMLElement).closest('[data-grid-editor], .grid__actions')) startEdit(cell);
  };

  const onContextMenu = (event: TargetedMouseEvent<HTMLTableSectionElement>): void => {
    const cell = cellOf(event.target);
    if (!props.onContextMenu || !cell) return;
    event.preventDefault();
    let current = selection;
    if (!selectedRows(selection).includes(cell.row)) {
      current = cell.col < 0 ? selectRows(selection, cell.row, bounds, 'replace') : selectCell(cell);
      setSelection(current);
    }
    props.onContextMenu({ x: event.clientX, y: event.clientY }, selectedRows(current).map((index) => rowId(viewRows[index]!)));
  };

  const setFilter = (columnId: string, filter: ColumnFilter | undefined): void => setFilters((current) => withFilter(current, columnId, filter));
  const filterColumn = filterFor ? columns.find((column) => column.id === filterFor.columnId) : undefined;
  const allSelected = viewRows.length > 0 && selection.ranges.some((range) => range.top === 0 && range.bottom >= viewRows.length - 1 && range.left === 0 && range.right >= columns.length - 1);
  const activeCell = selection.ranges.length > 0 ? selection.anchor : null;

  return (
    <div class="grid" data-testid={props.testId}>
      <div
        ref={container} class="grid__scroll" tabIndex={0} role="group" aria-label={props.label}
        aria-activedescendant={activeCell ? `${props.testId ?? 'grid'}-c-${activeCell.row}-${activeCell.col}` : undefined}
        onScroll={(event) => {
          const top = event.currentTarget.scrollTop;
          setScroll((current) => (current.top === top ? current : { ...current, top }));
        }}
        onKeyDown={onKeyDown} onCopy={(event) => onCopy(event, false)} onCut={(event) => onCopy(event, true)} onPaste={onPaste}
        onFocus={() => {
          // Arriving by keyboard: the first cell becomes the active one.
          if (selection.ranges.length === 0 && viewRows.length > 0 && !dragging.current) setSelection(selectCell({ row: 0, col: 0 }));
        }}
      >
        <table
          class="grid__table" role="grid" aria-label={props.label} aria-rowcount={viewRows.length + 1} aria-colcount={columns.length}
          aria-multiselectable="true" style={{ width: `max(100%, ${tableWidth}px)` }}
        >
          <colgroup>
            {gutter ? <col style={{ width: `${GUTTER_WIDTH}px` }} /> : null}
            {columns.map((column, index) => <col key={column.id} style={{ width: `${colWidths[index]}px` }} />)}
            <col />
            {props.rowActions ? <col style={{ width: `${ACTIONS_WIDTH}px` }} /> : null}
          </colgroup>
          <GridHeader
            columns={columns} frozenCount={frozenCount} offsets={offsets} gutter={gutter} actions={props.rowActions !== undefined}
            sort={sort} filters={filters} sortable={props.sortable !== false} filterable={props.filterable !== false}
            allSelected={allSelected} openFilter={filterFor?.columnId ?? null}
            onSort={(columnId, additive) => setSort(toggleSort(sort, columnId, additive))}
            onOpenFilter={(columnId, anchor) => setFilterFor(filterFor?.columnId === columnId ? null : { columnId, anchor })}
            onResizeStart={onResizeStart}
            onToggleAll={() => {
              // The focus first: arriving in an empty grid selects its first cell, which the choice made here replaces.
              focusGrid();
              setSelection(allSelected ? NO_SELECTION : selectAll(bounds));
            }}
          />
          <GridBody
            grid={props} viewRows={viewRows} window={win} rowHeight={rowHeight} offsets={offsets} frozenCount={frozenCount} gutter={gutter}
            selection={selection} bounds={bounds} editing={editing} commitText={commitText} idPrefix={props.testId ?? 'grid'}
            emptyText={filtered ? t('grid.emptyFiltered') : props.emptyText ?? t('grid.empty')}
            onEditText={(text) => setEditing((current) => (current ? { ...current, text } : current))}
            onEditorPick={(value) => {
              commitEdit(value);
            }}
            onEditorBlur={() => {
              if (closing.current || !editing) return;
              // Leaving a text editor keeps what was typed; leaving a list of choices gives it up.
              if (columns[editing.col]?.choices || !commitEdit()) stopEdit();
            }}
            onEditorCancel={stopEdit}
            onMouseDown={onMouseDown} onMouseOver={onMouseOver} onDblClick={onDblClick} onContextMenu={onContextMenu}
            onAdded={() => {
              const element = container.current;
              if (element) requestAnimationFrame(() => { element.scrollTop = element.scrollHeight; });
            }}
          />
        </table>
      </div>
      <GridStatus
        shown={viewRows.length} total={rows.length} filtered={filtered} selection={selection} bounds={bounds}
        valueAt={(row, col) => columns[col]!.value(viewRows[row]!)} kindAt={(col) => columns[col]!.kind}
        editable={props.onCommit !== undefined && columns.some((column) => column.editable !== undefined && column.editable !== false)}
        onClearFilters={() => setFilters({})}
      />
      {filterFor && filterColumn ? (
        <Popover anchor={filterFor.anchor} onClose={() => setFilterFor(null)} align={isNumericKind(filterColumn.kind) ? 'end' : 'start'}>
          <GridFilterPanel
            title={filterColumn.title} dateRange={filterColumn.kind === 'date'}
            values={distinctValues(applyFilters(rows, { ...filters, [filterColumn.id]: { kind: 'text', contains: '' } }, access), filterColumn.id, access)}
            filter={filters[filterColumn.id]} onFilter={(filter) => setFilter(filterColumn.id, filter)}
            sortDir={sort.find((spec) => spec.columnId === filterColumn.id)?.dir ?? null}
            onSort={props.sortable !== false && filterColumn.sortable !== false
              ? (dir) => setSort(dir ? [{ columnId: filterColumn.id, dir }] : sort.filter((spec) => spec.columnId !== filterColumn.id))
              : undefined}
          />
        </Popover>
      ) : null}
    </div>
  );
}
