// Use case: the Delete key over cells of a matrix (R-SMX-63..67). What a
// cell SHOWED decides: a date is cleared, a field of the mode is emptied, a
// state ("Completed", "Missing"...) removes its record - after ONE question.
// The fixed cells of the selection are emptied by the rule of their column.
import { blankKeepsRecord, clearedKind } from '../../domain/matrix/cells';
import type { MatrixWords } from '../../domain/matrix/options';
import type { GestureInfo } from '../../domain/model/records';
import { applyClear, planClear, type ClearedCell, type ClearPlan } from '../work/clear';
import { applyEntries, type EntryRefused, type MatrixEntry, type MatrixTarget } from './edits';
import type { MatrixModel } from './model';

export interface MatrixClearPlan {
  plan: ClearPlan;
  /** Fixed cells and sub-item texts, emptied as an entry of nothing. */
  blanks: MatrixEntry[];
}

/** R-SMX-63, R-SMX-64: what clearing these cells would do. `byDeleteKey` false: a blank pasted over a closed state changes nothing. */
export function planMatrixClear(model: MatrixModel, targets: readonly MatrixTarget[], byDeleteKey = true): MatrixClearPlan {
  const { work } = model.ctx;
  const fields = work.options.item.fields;
  const sub = work.options.subItems;
  const mode = model.mode;
  const fieldMode = mode.kind === 'text' || mode.kind === 'lead' || mode.kind === 'amount';
  const modeField = mode.kind === 'lead' ? fields.leadTime ?? '' : mode.field ? (fields as unknown as Record<string, string | undefined>)[mode.field] ?? mode.field : '';
  const cells: ClearedCell[] = [];
  const blanks: MatrixEntry[] = [];
  for (const target of targets) {
    if (target.kind === 'fixed') blanks.push({ target, value: null });
    if (target.kind === 'item') {
      const cell = model.cell(target.rowId, target.typeId);
      if (mode.kind === 'amount') {
        // R-SMX-48, R-SMX-49 (Smx_CostView.TakesGesture): in a mode of amounts every gesture, Delete included, is an
        // entry of the amount - the locks of the cell, a blank writes 0, all or nothing. A cell that shows nothing is left.
        if (cell.item && (cell.shown.value !== null || cell.shown.state !== undefined)) blanks.push({ target, value: '' });
        continue;
      }
      if (!cell.item || blankKeepsRecord(byDeleteKey, cell.shown)) continue;
      const kind = clearedKind(true, fieldMode, cell.shown);
      // R-SMX-45: a deadline that is the date of a sub-item clears THAT date.
      if (kind === 'date' && cell.owner && sub?.fields.end) cells.push({ entity: sub.entity, id: cell.owner.id, showed: { field: sub.fields.end } });
      else if (kind === 'date') cells.push({ entity: work.options.item.entity, id: cell.item.id, showed: { field: fields.end } });
      else if (kind === 'field') cells.push({ entity: work.options.item.entity, id: cell.item.id, showed: { field: modeField } });
      else if (kind === 'state') cells.push({ entity: work.options.item.entity, id: cell.item.id, showed: 'state' });
    }
    if (target.kind === 'sub' && sub) {
      const cell = model.subCell(target.rowId, target.typeId, target.title);
      if (!cell.sub || blankKeepsRecord(byDeleteKey, cell.shown) || mode.kind === 'lead' || mode.kind === 'amount') continue;
      const kind = clearedKind(true, mode.kind === 'text', cell.shown);
      if (kind === 'date' && sub.fields.end) cells.push({ entity: sub.entity, id: cell.sub.id, showed: { field: sub.fields.end } });
      else if (kind === 'field') cells.push({ entity: sub.entity, id: cell.sub.id, showed: { field: mode.field ?? 'comments' } });
      else if (kind === 'state') cells.push({ entity: sub.entity, id: cell.sub.id, showed: 'state' });
    }
  }
  return { plan: planClear(model.ctx.services, cells), blanks };
}

/** R-SMX-66: the answer "No" of a mixed selection: the dates and the other cells are emptied, no record is deleted. */
export function keepRecords(clear: MatrixClearPlan): MatrixClearPlan {
  return { blanks: clear.blanks, plan: { ...clear.plan, items: [], subItems: [], failures: [], question: '' } };
}

export interface MatrixClearOutcome {
  deleted: number;
  cleared: number;
  failures: ClearPlan['failures'];
  refusals: EntryRefused[];
}

/** R-SMX-65..67: applies a plan the user confirmed; one history entry for the whole gesture. */
export function applyMatrixClear(model: MatrixModel, clear: MatrixClearPlan, gesture: GestureInfo, words: MatrixWords): MatrixClearOutcome {
  const out: MatrixClearOutcome = { deleted: 0, cleared: 0, failures: clear.plan.failures, refusals: [] };
  const { plan, blanks } = clear;
  model.ctx.services.store.group(gesture, () => {
    if (blanks.length > 0) {
      const report = applyEntries(model.ctx, blanks, { mode: model.mode.key, words, gesture });
      out.cleared += report.written;
      out.refusals = report.refusals;
    }
    if (plan.items.length + plan.subItems.length + plan.cleared.length > 0) {
      const done = applyClear(model.ctx.services, plan);
      if (done.ok) {
        out.deleted = done.value.deleted;
        out.cleared += done.value.cleared;
      }
    }
  });
  return out;
}
