// The one grid of the application (architecture § 8 bis B): rows and columns
// virtualised, columns and rows frozen, header bands, the keyboard of a
// spreadsheet, in-place editing, multi-range selection, fill handle, paste of
// blocks, sort, filters, grouping, find, export. Generic: columns and rows
// come from the caller, and every write goes back to it as ONE batch per gesture.
import type { JSX, TargetedClipboardEvent } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { KitContext } from '../context';
import { ContextMenu, Menu } from '../Menu';
import { Popover } from '../Popover';
import { autoFitColumns, createGridApi, exportDisplayed } from './api';
import type { PasteTarget } from './clipboard';
import { defaultMenuItems } from './default-menu';
import { cellEditText, performGesture, type EditRequest } from './edits';
import { toggleSort } from './filter';
import { clipboardIsForCells } from './focus';
import { GridBody } from './GridBody';
import { GridColumnsPanel } from './GridColumnsPanel';
import { GridFilterPopover } from './GridFilterPopover';
import { GridFind } from './GridFind';
import { GridHeader } from './GridHeader';
import { GridReport } from './GridReport';
import { GridStatus } from './GridStatus';
import { startReorder, startResize, type DropTarget } from './header-drag';
import { headerMenuItems, runHeaderAction } from './header-menu';
import { handleGridKey } from './keys';
import { columnWindow, rowWindow } from './layout';
import { clearSelection, clipboardOf, fillSelectionWith, fillSource, pasteContent } from './ops';
import { onBodyContextMenu, onBodyDoubleClick, onBodyMouseDown, type PointerState } from './pointer';
import { useGridPrint } from './print';
import { isWorthShowing, reportLines, type EditReport } from './report';
import type { EditingCell, GridRuntime } from './runtime';
import { selectAll, selectCell, type Range, type Selection } from './selection';
import type { GridActionId, GridProps, MenuTarget } from './types';
import { useSelectionTotals } from './use-aggregates';
import { useGridModel } from './use-grid-model';
import { useGridSync } from './use-grid-sync';
import { useViewport, type Viewport } from './use-viewport';
import { moveColumn, setColumnWidth, toggleCollapsed } from './view-state';

const NO_SELECTION: Selection = { anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 }, ranges: [] };
/** The window of rows moves by this many rows: a small scroll draws nothing new. */
const ROW_STEP = 4;
const COLUMN_STEP = 3;
/** Rows an embedded grid shows before it scrolls, and the room its horizontal scroll bar may take. */
const EMBEDDED_ROWS = 10;
const SCROLLBAR_ROOM = 16;

type Panel =
  | { type: 'filter'; columnId: string; anchor: Element | null }
  | { type: 'columns'; anchor: Element | null }
  | { type: 'menu'; at: { x: number; y: number }; target: MenuTarget }
  | { type: 'header'; at: { x: number; y: number }; columnId: string };

export function DataGrid<R>(given: GridProps<R>): JSX.Element {
  const kit = useContext(KitContext);
  const t = kit.t;
  const runtime = useRef<GridRuntime<R> | null>(null);
  const latest = (): GridRuntime<R> => runtime.current!;
  // The commands of the application act on the grid that has the focus.
  const api = useMemo(() => createGridApi(latest), []);
  // What every grid has even when its screen brings none: the export of what is displayed, and a context menu of its own gestures.
  const props: GridProps<R> = {
    ...given,
    onExport: given.onExport ?? kit.exportTable,
    menuItems: given.menuItems ?? (() => defaultMenuItems(api, t, {
      writable: given.onEdit !== undefined,
      offered: (action) => (action === 'find' ? given.features?.find !== false : action === 'columns' ? given.features?.columns !== false
        : action === 'fillDown' || action === 'fillRight' ? given.features?.fill !== false : (given.onExport ?? kit.exportTable) !== undefined),
    })),
    onMenuRun: given.menuItems ? given.onMenuRun : (id) => api.run(id as GridActionId),
  };
  const embedded = props.embedded === true ? {} : props.embedded || null;
  const model = useGridModel(props);
  const { columns, display, bounds, metrics } = model;
  const [selection, setSelectionState] = useState<Selection>(NO_SELECTION);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [finding, setFinding] = useState(false);
  const [report, setReport] = useState<EditReport | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const [fillPreview, setFillPreview] = useState<Range | null>(null);
  const [dropMark, setDropMark] = useState<DropTarget | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const anchorId = useRef<string | null>(null);
  const pointer = useRef<PointerState>({ dragging: false });
  const commitText = useRef<(() => string) | null>(null);
  const closing = useRef(false);
  const leaving = useRef(false);
  const idPrefix = props.testId ?? 'grid';
  const hasSelection = selection.ranges.length > 0;
  const writable = props.onEdit !== undefined;

  /** The report of the last gesture goes away with the next one: a key or a click in the cells. */
  const dismiss = (event: Event): void => {
    if ((report === null && notice === null) || (event.target as HTMLElement).closest('[data-grid-ignore]')) return;
    if (event instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    setReport(null);
    setNotice(null);
  };

  const windowsOf = (view: Viewport) => ({
    rows: rowWindow(view.top, view.height, metrics.rowHeight, bounds.rows, undefined, ROW_STEP),
    cols: columnWindow(metrics.centerOffsets, view.left, view.width - metrics.leftWidth - metrics.rightWidth, undefined, COLUMN_STEP),
  });
  const { viewport, onScroll } = useViewport(container, (view) => {
    const win = windowsOf(view);
    return `${win.rows.start}:${win.rows.end}:${win.cols.start}:${win.cols.end}`;
  });
  const win = windowsOf(viewport);

  const setSelection = (next: Selection): void => {
    anchorId.current = next.ranges.length > 0 ? model.idAt(next.anchor.row) : null;
    setSelectionState(next);
  };
  const focusGrid = (): void => container.current?.focus({ preventScroll: true });
  const say = (message: string): void => {
    setNotice(message);
    setReport(null);
    props.onProblem?.(message);
  };

  const requestsOf = (targets: readonly PasteTarget[]): { requests: EditRequest<R>[]; skipped: number } => {
    const requests: EditRequest<R>[] = [];
    let skipped = 0;
    for (const target of targets) {
      const row = model.rowAt(target.row);
      const column = columns[target.col];
      if (row === undefined || !column) skipped += 1;
      else requests.push({ row, column, text: target.text });
    }
    return { requests, skipped };
  };

  /** ONE gesture: one batch to the hosting view, one report. True when nothing was refused. */
  const write: GridRuntime<R>['write'] = (requests, kind, extra) => {
    const done = performGesture(requests, kind, { rowId: props.rowId, onEdit: props.onEdit, lockedReason: t('grid.readOnlyCell'), ...extra });
    setNotice(null);
    setReport(isWorthShowing(done) ? done : null);
    setLive(reportLines(done, t).join(' '));
    props.onReport?.(done);
    return done.refused === 0;
  };

  const stopEdit = (): void => {
    closing.current = true;
    commitText.current = null;
    setEditing(null);
    focusGrid();
  };
  const startEdit = (cell: { row: number; col: number }, replaceWith?: string): void => {
    const row = model.rowAt(cell.row);
    const column = columns[cell.col];
    if (row === undefined || !column) return;
    if (column.kind === 'bool' && !column.editor) {
      write([{ row, column, text: column.value(row) === true ? 'false' : 'true' }], 'toggle');
      return;
    }
    closing.current = false;
    setEditing({ row: cell.row, col: cell.col, text: replaceWith ?? cellEditText(column, row), selectAll: replaceWith === undefined });
  };
  const commitEdit = (text?: string, fill = false): boolean => {
    if (!editing) return true;
    const row = model.rowAt(editing.row);
    const column = columns[editing.col];
    if (row === undefined || !column) {
      stopEdit();
      return true;
    }
    const kept = text ?? commitText.current?.() ?? editing.text;
    const done = fill ? fillSelectionWith(latest(), kept) : write([{ row, column, text: kept }], 'edit');
    // A refused entry stays in its editor, for the user to correct it.
    if (!done && !fill) return false;
    stopEdit();
    return true;
  };

  const rt: GridRuntime<R> = {
    props, t, model, writable, selection, hasSelection, setSelection, editing, startEdit, commitEdit, stopEdit, write, requestsOf, say,
    announce: setLive, focus: focusGrid, leaving, scroller: () => container.current,
    pageRows: Math.max(1, Math.floor((viewport.height - metrics.headerHeight) / metrics.rowHeight) - 1),
    pageCols: Math.max(1, win.cols.end - win.cols.start - 4),
    fillPreview, setFillPreview,
    openFilter: (columnId) => setPanel({ type: 'filter', columnId, anchor: container.current?.querySelector(`th[data-column="${CSS.escape(columnId)}"]`) ?? container.current }),
    openFind: () => setFinding(true),
    openColumns: () => setPanel({ type: 'columns', anchor: root.current?.querySelector('[data-testid="grid-columns-open"]') ?? container.current }),
    openMenu: (at, target) => setPanel({ type: 'menu', at, target }),
    toggleGroup: (key) => model.setView((view) => toggleCollapsed(view, key)),
  };
  runtime.current = rt;

  const shownRows = useMemo(() => display.reduce((count, item) => count + (item.kind === 'data' ? 1 : 0), 0), [display]);
  useGridSync(rt, container, anchorId, setSelectionState, model.view.groupBy.length > 0 ? model.sortedRows.length : shownRows);
  const totals = useSelectionTotals(selection, bounds, {
    valueAt: (row, col) => {
      const record = model.rowAt(row);
      return record === undefined ? undefined : columns[col]?.value(record);
    },
    kindAt: (col) => columns[col]?.kind ?? 'text',
  }, display);

  // A companion pane follows what is displayed.
  useEffect(() => {
    props.onDisplay?.({ rowIds: display.map((item) => (item.kind === 'data' ? props.rowId(item.row) : null)), rowHeight: metrics.rowHeight, headerHeight: metrics.headerHeight });
  }, [display, metrics.rowHeight, metrics.headerHeight]);

  useGridPrint(root, latest);

  useEffect(() => () => {
    kit.grids?.release(api);
    props.onApi?.(null);
  }, []);

  /** The focus decides, not the target of the event: that one follows the text caret, which may sit in the "add" line. */
  const forCells = (): boolean => clipboardIsForCells<Element>(container.current, document.activeElement);
  const onCopy = (event: TargetedClipboardEvent<HTMLDivElement>, cut: boolean): void => {
    if (editing || !hasSelection || !forCells()) return;
    const content = clipboardOf(rt);
    if (!content) return;
    event.clipboardData?.setData('text/plain', content.plain);
    event.clipboardData?.setData('text/html', content.html);
    event.preventDefault();
    if (cut) clearSelection(rt, 'cut');
    else setLive(t('grid.copied'));
  };
  const onPaste = (event: TargetedClipboardEvent<HTMLDivElement>): void => {
    if (editing || !forCells()) return;
    event.preventDefault();
    pasteContent(rt, { plain: event.clipboardData?.getData('text/plain') ?? '', html: event.clipboardData?.getData('text/html') ?? '' });
  };

  const widthOf = (columnId: string): number => metrics.widths[columns.findIndex((column) => column.id === columnId)] ?? 0;
  const allSelected = bounds.rows > 0 && selection.ranges.some((range) => range.top === 0 && range.bottom >= bounds.rows - 1 && range.left === 0 && range.right >= bounds.cols - 1);
  const active = hasSelection ? selection.anchor : null;
  const gutter = metrics.gutterWidth > 0;
  const leftEnd = model.leftCount;
  const centerEnd = leftEnd + model.centerCount;
  const colWidths = (from: number, to: number): JSX.Element[] => {
    const cols: JSX.Element[] = [];
    for (let col = from; col < to; col++) cols.push(<col key={columns[col]!.id} style={{ width: `${metrics.widths[col]}px` }} />);
    return cols;
  };

  return (
    <div ref={root} class={`grid grid--${model.view.density}${embedded ? ' grid--embedded' : ''}${props.wrap ? ' grid--wrap' : ''}`} data-testid={props.testId}>
      {finding ? <GridFind rt={rt} latest={latest} onClose={() => { setFinding(false); focusGrid(); }} /> : null}
      <div
        ref={container} class="grid__scroll" tabIndex={0} role="grid" aria-label={props.label} aria-description={t('grid.leaveHint')} aria-multiselectable="true"
        aria-rowcount={bounds.rows + 1} aria-colcount={bounds.cols} aria-readonly={writable ? undefined : 'true'}
        aria-activedescendant={active ? `${idPrefix}-c-${active.row}-${active.col}` : undefined}
        style={embedded ? { maxHeight: `${metrics.headerHeight + (embedded.maxRows ?? EMBEDDED_ROWS) * metrics.rowHeight + (props.addRow ? metrics.rowHeight : 0) + SCROLLBAR_ROOM}px` } : undefined}
        onScroll={onScroll} onKeyDown={(event) => { dismiss(event); handleGridKey(rt, event); }}
        onCopy={(event) => onCopy(event, false)} onCut={(event) => onCopy(event, true)} onPaste={onPaste}
        onFocus={() => {
          leaving.current = false;
          kit.grids?.activate(api);
          props.onApi?.(api);
          // Arriving by keyboard: the first cell becomes the active one.
          if (!hasSelection && bounds.rows > 0 && bounds.cols > 0 && !pointer.current.dragging) setSelection(selectCell({ row: 0, col: 0 }));
        }}
      >
        <table class="grid__table" role="presentation" style={{ width: `max(100%, ${metrics.totalWidth}px)` }}>
          <colgroup>
            {gutter ? <col style={{ width: `${metrics.gutterWidth}px` }} /> : null}
            {colWidths(0, leftEnd)}
            {win.cols.before > 0 ? <col style={{ width: `${win.cols.before}px` }} /> : null}
            {colWidths(leftEnd + win.cols.start, leftEnd + win.cols.end)}
            {win.cols.after > 0 ? <col style={{ width: `${win.cols.after}px` }} /> : null}
            <col />
            {colWidths(centerEnd, columns.length)}
            {props.rowActions ? <col style={{ width: `${metrics.actionsWidth}px` }} /> : null}
          </colgroup>
          <GridHeader
            rt={rt} colWin={win.cols} allSelected={allSelected} openFilter={panel?.type === 'filter' ? panel.columnId : null}
            onTitlePointerDown={(columnId, event) => {
              const shift = event.shiftKey;
              if (!root.current) return;
              startReorder(event, root.current, {
                over: (target) => setDropMark(model.features.columns ? target : null),
                drop: (target) => {
                  setDropMark(null);
                  if (target && model.features.columns) model.setView((view) => moveColumn(model.seeds, view, columnId, target.columnId, target.side));
                },
                click: () => {
                  if (props.sortable === false || model.columnById.get(columnId)?.sortable === false) return;
                  latest().model.setView((view) => ({ ...view, sort: toggleSort(view.sort, columnId, shift) }));
                },
              });
            }}
            onOpenFilter={(columnId, anchor) => setPanel(panel?.type === 'filter' && panel.columnId === columnId ? null : { type: 'filter', columnId, anchor })}
            onResizeStart={(columnId, event) => startResize(event, widthOf(columnId), {
              preview: (width) => model.previewWidth(columnId, width),
              commit: (width) => {
                model.previewWidth(null);
                if (width !== widthOf(columnId)) model.setView((view) => setColumnWidth(model.seeds, view, columnId, width));
              },
            })}
            onAutoFit={(columnId) => autoFitColumns(rt, [columnId])}
            onHeaderMenu={(columnId, at) => setPanel({ type: 'header', at, columnId })}
            onToggleAll={() => {
              // The focus first: arriving in an empty grid selects its first cell, which the choice made here replaces.
              focusGrid();
              setSelection(allSelected ? NO_SELECTION : selectAll(bounds));
            }}
          />
          <GridBody
            rt={rt} rowWin={win.rows} colWin={win.cols} handle={fillSource(rt)} commitText={commitText} idPrefix={idPrefix}
            emptyText={model.filtered ? t('grid.emptyFiltered') : props.emptyText ?? t('grid.empty')}
            onEditText={(text) => setEditing((current) => (current ? { ...current, text } : current))}
            onEditorPick={(value) => {
              commitEdit(value);
            }}
            onEditorBlur={() => {
              if (closing.current || !editing) return;
              // Leaving a text editor keeps what was typed; leaving a list of choices gives it up.
              if (columns[editing.col]?.choices || !commitEdit()) stopEdit();
            }}
            onMouseDown={(event) => { dismiss(event); onBodyMouseDown(rt, pointer.current, latest, event); }}
            onDblClick={(event) => onBodyDoubleClick(rt, event)} onContextMenu={(event) => onBodyContextMenu(rt, event)}
            onAdded={() => {
              const element = container.current;
              if (element) requestAnimationFrame(() => { element.scrollTop = element.scrollHeight; });
            }}
          />
        </table>
      </div>
      {report ? <GridReport report={report} onClose={() => setReport(null)} /> : null}
      {notice && !report ? (
        <div class="grid__report grid__report--warning" role="alert" data-testid="grid-notice" data-grid-ignore="">
          <span class="grid__report-lines">{notice}</span>
          <button type="button" class="btn btn--ghost btn--sm" onClick={() => setNotice(null)}>{t('kit.close')}</button>
        </div>
      ) : null}
      {/* An embedded grid keeps its status bar for when it has something to say: a filter is on (how many rows, clear it), several cells are selected (what they add up to). */}
      {!embedded || embedded.status || model.filtered || (totals.totals?.cells ?? 0) > 1 ? (
        <GridStatus
          rt={rt} total={props.rows.length} shown={model.view.groupBy.length > 0 ? model.sortedRows.length : shownRows} totals={totals.totals} pending={totals.pending}
          onClearFilters={() => { model.setView((view) => ({ ...view, filters: {} })); focusGrid(); }}
          onColumns={(anchor) => setPanel(panel?.type === 'columns' ? null : { type: 'columns', anchor })}
          onExport={props.onExport ? (format) => exportDisplayed(rt, format) : undefined}
        />
      ) : null}
      <div class="grid__live" aria-live="polite" role="status" data-testid="grid-live">{live}</div>
      {dropMark ? <div class="grid__drop-mark" style={{ left: `${dropMark.x - 1}px`, top: `${dropMark.top}px`, height: `${dropMark.height}px` }} /> : null}
      {panel?.type === 'filter' ? <GridFilterPopover rt={rt} columnId={panel.columnId} anchor={panel.anchor} onClose={() => { setPanel(null); focusGrid(); }} /> : null}
      {panel?.type === 'columns' ? (
        <Popover anchor={panel.anchor} onClose={() => setPanel(null)} align="end">
          <GridColumnsPanel rt={rt} onClose={() => { setPanel(null); focusGrid(); }} />
        </Popover>
      ) : null}
      {panel?.type === 'menu' && props.menuItems ? (
        <ContextMenu
          at={panel.at} items={props.menuItems(panel.target)} header={props.menuHeader} label={props.label}
          onRun={(id) => props.onMenuRun?.(id, panel.target)} onClose={() => { setPanel(null); focusGrid(); }}
        />
      ) : null}
      {panel?.type === 'header' ? (
        <Popover anchor={panel.at} onClose={() => setPanel(null)}>
          <Menu
            items={headerMenuItems(rt, panel.columnId)} label={model.columnById.get(panel.columnId)?.title ?? ''} onClose={() => setPanel(null)}
            onRun={(id) => runHeaderAction(latest(), panel.columnId, id, { autoFit: (columnId) => autoFitColumns(latest(), [columnId]) })}
          />
        </Popover>
      ) : null}
    </div>
  );
}
