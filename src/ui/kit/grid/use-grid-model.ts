// What the grid draws, derived from its columns, its rows and the state of
// the view: the columns in order with their widths and frozen sides, the rows
// filtered, sorted and grouped, and the geometry both need. The state of the
// view is the caller's when it asks for it (saved views), else the grid's own.
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { KitContext } from '../context';
import { defaultAggregate } from './aggregate';
import { cellText } from './edits';
import { applyFilters, isFilterActive, sortRows, type CellAccess } from './filter';
import { combineFormats } from './format-rules';
import { flatColumn, outlineRows } from './outline';
import { groupRows, type DisplayRow, type GroupRow, type Subtotal } from './grouping';
import { columnOffsets, columnWidth, frozenOffsets, rightOffsets } from './layout';
import type { Bounds } from './selection';
import type { CellFormat, GridColumn, GridFeatures, GridProps } from './types';
import { arrangeColumns, EMPTY_VIEW, ROW_HEIGHTS, sanitizeViewState, type ColumnSeed, type GridViewState, spelledOut } from './view-state';

export const BAND_HEIGHT = 24;
export const TITLE_HEIGHT = 32;
export const GUTTER_WIDTH = 36;
export const ACTIONS_WIDTH = 112;

export interface GridMetrics {
  rowHeight: number;
  headerHeight: number;
  hasBands: boolean;
  gutterWidth: number;
  actionsWidth: number;
  /** Width of each column, in display order. */
  widths: number[];
  /** Sticky offset of each column frozen on the left, then of each one frozen on the right. */
  leftOffsets: number[];
  rightOffsets: number[];
  /** Left edge of each scrolling column among the scrolling ones; one more entry holds their total width. */
  centerOffsets: number[];
  /** What the frozen sides cover: gutter and left columns; right columns and row actions. */
  leftWidth: number;
  rightWidth: number;
  totalWidth: number;
}

export interface GridModel<R> {
  view: GridViewState;
  setView(change: (view: GridViewState) => GridViewState): void;
  /** How the columns are declared: what the changes of the view are computed from. */
  seeds: ColumnSeed[];
  /** The columns drawn, in order: frozen left, scrolling, frozen right. */
  columns: GridColumn<R>[];
  leftCount: number;
  centerCount: number;
  rightCount: number;
  hiddenColumns: GridColumn<R>[];
  columnById: Map<string, GridColumn<R>>;
  access: CellAccess<R>;
  /** The conditional format of a cell: the one of the hosting view, then the rules of the user. */
  format: ((row: R, column: GridColumn<R>) => CellFormat | undefined) | undefined;
  /** The same, amounts in units rather than cents: what the conditions of filters compare. */
  filterAccess: CellAccess<R>;
  /** The rows the filters keep, sorted, before grouping. */
  sortedRows: R[];
  /** The rows drawn: group headers and data rows. */
  display: DisplayRow<R>[];
  bounds: Bounds;
  filtered: boolean;
  subtotals: Subtotal[];
  metrics: GridMetrics;
  features: GridFeatures;
  /** The record of a display row, undefined for a group header. */
  rowAt(index: number): R | undefined;
  groupAt(index: number): GroupRow | undefined;
  /** The stable id of a display row. */
  idAt(index: number): string | null;
  /** A column width being dragged: drawn at once, written to the view when the drag ends. */
  previewWidth(columnId: string | null, width?: number): void;
}

export function groupRowId(key: string): string {
  return `group:${key}`;
}

function sum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

export function useGridModel<R>(props: GridProps<R>): GridModel<R> {
  const { columns: declared, rows, rowId } = props;
  const controlled = props.viewState !== undefined && props.onViewStateChange !== undefined;
  // A grid that keeps its own state remembers it for the user (`stateKey`): what was kept is read once, the columns that left ignored.
  const memory = useContext(KitContext).gridStates;
  const key = controlled ? undefined : props.stateKey;
  const remembered = (raw: unknown): GridViewState => sanitizeViewState(raw, declared.map((column) => column.id)).state;
  /** What is kept: an embedded grid opens again with every row (its filters and folded groups are of the moment). */
  const kept = (state: GridViewState): GridViewState => (props.embedded ? { ...state, filters: {}, collapsed: [] } : state);
  const [own, setOwn] = useState<GridViewState>(() => props.viewState ?? (key && memory ? remembered(memory.read(key)) : EMPTY_VIEW));
  const view = controlled ? props.viewState! : own;
  const latest = useRef(view);
  latest.current = view;
  const [preview, setPreview] = useState<{ id: string; width: number } | null>(null);

  const setView = (change: (current: GridViewState) => GridViewState): void => {
    const previous = latest.current;
    const next = change(previous);
    if (next === previous) return;
    latest.current = next;
    setOwn(next);
    const spelled = spelledOut(seeds, previous);
    props.onViewStateChange?.(next, spelled);
    if (key) memory?.write(key, kept(next), previous, spelled);
  };
  // An arrangement kept by the grid is a gesture like another: undo and redo put it back through here.
  useEffect(() => (key ? memory?.attach?.(key, (raw) => {
    const state = remembered(raw);
    latest.current = state;
    setOwn(state);
  }) : undefined), [key, memory]);

  const frozenCount = props.frozenCount ?? 0;
  const seeds = useMemo<ColumnSeed[]>(() => declared.map((column, index) => ({
    id: column.id, width: column.width, hidden: column.hidden, pin: column.pin ?? (index < frozenCount ? 'left' : undefined),
  })), [declared, frozenCount]);

  const arranged = useMemo(() => {
    const byId = new Map(declared.map((column) => [column.id, column]));
    const placed = arrangeColumns(seeds, view);
    const pick = (list: readonly ColumnSeed[]): GridColumn<R>[] => list.map((seed) => byId.get(seed.id)!);
    return { byId, left: pick(placed.left), center: pick(placed.center), right: pick(placed.right), hidden: pick(placed.hidden), widths: placed.widths };
  }, [declared, seeds, view.columns]);
  const grouped = props.features?.group !== false && view.groupBy.some((id) => arranged.byId.has(id));
  // Grouped by a column, the rows no longer follow their parents: a mark of child would name a parent that is not above.
  const columns = useMemo(() => {
    const placed = [...arranged.left, ...arranged.center, ...arranged.right];
    return grouped ? placed.map(flatColumn) : placed;
  }, [arranged, grouped]);

  // What the hosting view computes, then the rules the user wrote in the view.
  const format = useMemo(() => combineFormats(props.format, view.formats, cellText, props.today), [props.format, view.formats, props.today]);
  const access = useMemo<CellAccess<R>>(() => {
    const byId = arranged.byId;
    return {
      text: (row, id) => (byId.has(id) ? cellText(byId.get(id)!, row) : ''),
      value: (row, id) => byId.get(id)?.value(row),
      state: format ? (row, id) => (byId.has(id) ? format(row, byId.get(id)!)?.tone : undefined) : undefined,
    };
  }, [arranged.byId, format]);
  // Amounts are stored in cents: a condition typed "12.50" compares units.
  const filterAccess = useMemo<CellAccess<R>>(() => ({
    ...access,
    value: (row, id) => {
      const column = arranged.byId.get(id);
      const value = column?.value(row);
      return column?.kind === 'money' && typeof value === 'number' ? value / 100 : value;
    },
  }), [access, arranged.byId]);

  const features: GridFeatures = { fill: true, group: true, find: true, columns: true, ...props.features };
  const groupBy = useMemo(() => (features.group ? view.groupBy.filter((id) => arranged.byId.has(id)) : []), [features.group, view.groupBy, arranged.byId]);
  // An outline keeps its shape: `outlineRows` filters and sorts inside it. Rows the user groups by a column are a flat list again.
  const depthOf = groupBy.length === 0 ? props.outline?.depth : undefined;
  const pinnedOf = props.outline?.pinned;
  const filtering = Object.values(view.filters).some(isFilterActive);
  const passing = useMemo(() => (depthOf ? rows as R[] : applyFilters(rows, view.filters, filterAccess)), [rows, view.filters, filterAccess, depthOf === undefined]);
  const sortedRows = useMemo(() => (depthOf
    ? outlineRows(
        rows, { depth: depthOf, pinned: pinnedOf },
        filtering ? (list) => applyFilters(list, view.filters, filterAccess) : null, view.sort.length > 0 ? (list) => sortRows(list, view.sort, access) : null,
      )
    : sortRows(passing, view.sort, access)), [passing, view.sort, access, rows, view.filters, filterAccess, filtering, depthOf === undefined]);
  const subtotals = useMemo<Subtotal[]>(() => (groupBy.length === 0 ? [] : columns.flatMap((column) => {
    const chosen = view.subtotals[column.id];
    const aggregate = chosen === 'none' ? null : chosen ?? (column.aggregate === false ? null : column.aggregate ?? defaultAggregate(column.kind));
    return aggregate ? [{ columnId: column.id, aggregate }] : [];
  })), [groupBy, columns, view.subtotals]);
  const display = useMemo(
    () => groupRows(sortedRows, groupBy, new Set(view.collapsed), access, subtotals, view.sort),
    [sortedRows, groupBy, view.collapsed, access, subtotals, view.sort],
  );

  const gutterWidth = props.selectable !== false ? GUTTER_WIDTH : 0;
  const actionsWidth = props.rowActions ? props.rowActionsWidth ?? ACTIONS_WIDTH : 0;
  const metrics = useMemo<GridMetrics>(() => {
    const widthOf = (column: GridColumn<R>): number =>
      columnWidth(column, preview?.id === column.id ? preview.width : arranged.widths.get(column.id));
    const left = arranged.left.map(widthOf);
    const center = arranged.center.map(widthOf);
    const right = arranged.right.map(widthOf);
    const hasBands = columns.some((column) => column.band);
    const leftWidth = gutterWidth + sum(left);
    const rightWidth = sum(right) + actionsWidth;
    return {
      rowHeight: view.density === 'normal' ? props.rowHeight ?? ROW_HEIGHTS.normal : ROW_HEIGHTS[view.density],
      headerHeight: TITLE_HEIGHT + (hasBands ? BAND_HEIGHT : 0), hasBands, gutterWidth, actionsWidth,
      widths: [...left, ...center, ...right],
      leftOffsets: frozenOffsets(left, left.length, gutterWidth), rightOffsets: rightOffsets(right, actionsWidth),
      centerOffsets: columnOffsets(center), leftWidth, rightWidth, totalWidth: leftWidth + sum(center) + rightWidth,
    };
  }, [arranged, columns, preview, gutterWidth, actionsWidth, view.density, props.rowHeight]);

  return {
    view, setView, seeds, columns, leftCount: arranged.left.length, centerCount: arranged.center.length, rightCount: arranged.right.length,
    hiddenColumns: arranged.hidden, columnById: arranged.byId, access, format, filterAccess, sortedRows, display,
    bounds: { rows: display.length, cols: columns.length },
    filtered: Object.values(view.filters).some(isFilterActive), subtotals, metrics, features,
    rowAt: (index) => {
      const item = display[index];
      return item?.kind === 'data' ? item.row : undefined;
    },
    groupAt: (index) => {
      const item = display[index];
      return item?.kind === 'group' ? item : undefined;
    },
    idAt: (index) => {
      const item = display[index];
      return !item ? null : item.kind === 'data' ? rowId(item.row) : groupRowId(item.key);
    },
    previewWidth: (columnId, width) => setPreview(columnId === null || width === undefined ? null : { id: columnId, width }),
  };
}
