// The gestures of the grid on its cells: copy, cut, paste, clear, fill
// (handle, double click, Ctrl+D, Ctrl+R, Ctrl+Enter). Each one becomes ONE
// batch of edits through `runtime.write` (architecture § 8 bis B).
import { copyBlock, planPaste, toClipboard, type PasteTarget } from './clipboard';
import { readClipboard, toHtmlTable } from './clipboard-html';
import { cellEditText, cellText, editableState } from './edits';
import { fillCells, fillShortcut, fillToNeighbour, type FillPlan } from './fill-plan';
import type { GridRuntime } from './runtime';
import { clampedRanges, rangeSize, selectedCells, type Range } from './selection';
import type { GridColumn } from './types';

/** The kinds a fill continues as a series; the others repeat (a list value has no "next"). */
const SERIES_KINDS = new Set(['text', 'longtext', 'code', 'integer', 'number', 'money', 'percent', 'date', 'month']);

export function continuesSeries<R>(column: GridColumn<R>): boolean {
  return column.series ?? (SERIES_KINDS.has(column.kind) && !column.choices);
}

/** The shown text of a display cell; a group row shows its label in the first column only. */
export function displayText<R>(rt: GridRuntime<R>, row: number, col: number): string {
  const column = rt.model.columns[col];
  const record = rt.model.rowAt(row);
  if (!column) return '';
  if (record !== undefined) return cellText(column, record);
  const group = rt.model.groupAt(row);
  return group && col === 0 ? group.text : '';
}

/**
 * The text a fill continues and Ctrl+D copies: what an editor would show. A
 * cell with choices gives its stored value instead of its label — the value
 * its editor commits — so that two choices shown alike are never confused.
 */
export function fillSourceText<R>(column: GridColumn<R>, record: R): string {
  if (!column.choices) return cellEditText(column, record);
  const value = column.value(record);
  if (value === null || value === undefined) return '';
  return Array.isArray(value) ? value.map(String).join('; ') : String(value);
}

function sourceText<R>(rt: GridRuntime<R>, row: number, col: number): string {
  const column = rt.model.columns[col];
  const record = rt.model.rowAt(row);
  return column && record !== undefined ? fillSourceText(column, record) : '';
}

export function isBlankCell<R>(rt: GridRuntime<R>, row: number, col: number): boolean {
  return displayText(rt, row, col).trim().length === 0;
}

/** The block the selection copies, as the two flavours a spreadsheet reads. */
export function clipboardOf<R>(rt: GridRuntime<R>): { plain: string; html: string } | null {
  if (!rt.hasSelection) return null;
  const { bounds, columns } = rt.model;
  const block = copyBlock(rt.selection, bounds, (row, col) => displayText(rt, row, col));
  if (block.length === 0) return null;
  const cols = Array.from(new Set(rt.selection.ranges.flatMap((range) => {
    const list: number[] = [];
    for (let col = range.left; col <= Math.min(range.right, bounds.cols - 1); col++) list.push(col);
    return list;
  }))).sort((a, b) => a - b);
  const textColumns = cols.map((col) => ['text', 'longtext', 'code'].includes(columns[col]?.kind ?? ''));
  return { plain: toClipboard(block), html: toHtmlTable(block, { textColumns }) };
}

/** Delete, and the second half of a cut: every selected cell that can be changed is emptied, in one gesture. */
export function clearSelection<R>(rt: GridRuntime<R>, kind: 'clear' | 'cut'): boolean {
  if (!rt.hasSelection) return false;
  const targets = selectedCells(rt.selection, rt.model.bounds).map((cell) => ({ ...cell, text: '' }));
  const { requests } = rt.requestsOf(targets);
  // A check box is not "emptied" by Delete: it would silently become "No".
  const cleared = requests.filter((request) => request.column.kind !== 'bool');
  return cleared.length > 0 ? rt.write(cleared, kind) : false;
}

/** A pasted block laid on the selection: one value fills it, a block repeats over a multiple of its size. */
export function pasteContent<R>(rt: GridRuntime<R>, content: { plain: string; html: string }): void {
  if (!rt.hasSelection) return;
  const plan = planPaste(readClipboard(content), rt.selection, rt.model.bounds);
  if (plan.targets.length === 0) {
    rt.say(rt.t('grid.pasteNothing'));
    return;
  }
  const { requests, skipped } = rt.requestsOf(plan.targets);
  rt.write(requests, 'paste', { clipped: plan.clipped, skipped });
}

function fillTargets<R>(rt: GridRuntime<R>, targets: readonly PasteTarget[]): boolean {
  if (targets.length === 0) return false;
  const { requests, skipped } = rt.requestsOf(targets);
  return rt.write(requests, 'fill', { skipped });
}

/** The end of a drag of the fill handle (or its double click): the series of the source continued over the target. */
export function applyFill<R>(rt: GridRuntime<R>, plan: FillPlan): boolean {
  const done = fillTargets(rt, fillCells(plan, {
    textAt: (row, col) => sourceText(rt, row, col),
    seriesAt: (col) => {
      const column = rt.model.columns[col];
      return column ? continuesSeries(column) : false;
    },
  }));
  // The source and what was filled stay selected, as in a spreadsheet.
  const { source, target } = plan;
  const whole: Range = {
    top: Math.min(source.top, target.top), bottom: Math.max(source.bottom, target.bottom),
    left: Math.min(source.left, target.left), right: Math.max(source.right, target.right),
  };
  rt.setSelection({ anchor: { row: source.top, col: source.left }, focus: { row: whole.bottom, col: whole.right }, ranges: [whole] });
  return done;
}

/** The block the fill handle belongs to: the only range of the selection, when there is exactly one. */
export function fillSource<R>(rt: GridRuntime<R>): Range | null {
  if (!rt.writable || !rt.model.features.fill || rt.editing) return null;
  const ranges = clampedRanges(rt.selection, rt.model.bounds);
  return ranges.length === 1 ? ranges[0]! : null;
}

/** Double click on the handle: down to the end of the column beside the block. */
export function fillToEnd<R>(rt: GridRuntime<R>): void {
  const source = fillSource(rt);
  if (!source) return;
  const plan = fillToNeighbour(source, rt.model.bounds, (row, col) => isBlankCell(rt, row, col));
  if (plan) applyFill(rt, plan);
}

/** Ctrl+D and Ctrl+R. */
export function fillByKey<R>(rt: GridRuntime<R>, direction: 'down' | 'right'): void {
  if (!rt.hasSelection || !rt.model.features.fill) return;
  fillTargets(rt, fillShortcut(rt.selection, direction, rt.model.bounds, (row, col) => sourceText(rt, row, col)));
}

/** Ctrl+Enter: one text written in every selected cell (the active cell's own when none is given). */
export function fillSelectionWith<R>(rt: GridRuntime<R>, text?: string): boolean {
  if (!rt.hasSelection) return false;
  const value = text ?? sourceText(rt, rt.selection.anchor.row, rt.selection.anchor.col);
  const targets = selectedCells(rt.selection, rt.model.bounds).map((cell) => ({ ...cell, text: value }));
  const { requests, skipped } = rt.requestsOf(targets);
  return requests.length > 0 ? rt.write(requests, text === undefined ? 'fill' : 'edit', { skipped }) : false;
}

/** True when the selection is more than one cell: Ctrl+Enter then fills it. */
export function isBlockSelected<R>(rt: GridRuntime<R>): boolean {
  const ranges = clampedRanges(rt.selection, rt.model.bounds);
  return ranges.length > 1 || (ranges.length === 1 && rangeSize(ranges[0]!) > 1);
}

/** Why the active cell cannot be edited, or true. */
export function activeCellState<R>(rt: GridRuntime<R>): true | string {
  if (!rt.writable) return rt.t('grid.readOnlyGrid');
  const column = rt.model.columns[rt.selection.anchor.col];
  const record = rt.model.rowAt(rt.selection.anchor.row);
  if (!column || record === undefined) return rt.t('grid.groupRowLocked');
  const state = editableState(column, record);
  return state === true ? true : state.length > 0 ? state : rt.t('grid.readOnlyCell');
}
