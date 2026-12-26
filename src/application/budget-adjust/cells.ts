// The cells of a pivot view the adjustments own (Tracker Bmx_GroupAdjust.
// TakesCell, Bmx_Adjust): a row of the grid read as a node of the rules — the
// total of a scenario, a subtotal, a total of the block of totals, the line
// of an adjustment — and the extension the grid asks before it locks them.
// The dialogs belong to the interface: it gives `ask` and `inform`.
import { isPastedTotal, type AdjNode } from '../../domain/budget-adjust/group';
import { isAdjustmentCategory } from '../../domain/budget-adjust/model';
import { ADJUSTMENT_LEAF, ADJUSTMENTS_LINE, TOTAL_LINE } from '../../domain/budget/options';
import type { MonthKey } from '../../domain/util/dates';
import type { CellExtension } from '../budget/extensions';
import { cellAmount, rowPlace, type PivotModel, type PivotRow } from '../budget/pivot-model';
import { adjustContext, textKit, type AdjustContext } from './context';
import { cellRoute, lineFacts, rowHint, saveSubtotal, subtotalQuestion, type SubtotalCell, type SubtotalWindow } from './group';
import { offTargetMarks, offTargetNoticeOf } from './overview';
import { totalRecordAt, type TotalWindow } from './total';

/** R-BUD-54: the row of a pivot view as the rules of the adjustments read it; undefined for a row they do not know (a label, a snapshot). */
export function nodeOfRow(a: AdjustContext, model: PivotModel, row: PivotRow): AdjNode | undefined {
  if (row.nature !== 'actual' && row.nature !== 'computed') return undefined;
  const nature = row.nature;
  if (row.role === 'total') return { nature, role: 'total', line: '', type: '', category: '' };
  const at = (levels: readonly string[], key: string): string => { const index = key === '' ? -1 : levels.indexOf(key); return index >= 0 ? row.path[index] ?? '' : ''; };
  if (row.role === 'grouped') {
    const levels = model.options.groupTotals ?? [];
    return { nature, role: 'grouped', line: '', type: at(levels, a.keys.type), category: at(levels, a.keys.category), typeDepth: row.path.length === 1 && levels[0] === a.keys.type };
  }
  if (row.role !== 'rollup' && row.role !== 'direct') return undefined;
  const levels = model.levels.map((level) => level.key);
  const line = at(levels, a.keys.line);
  // The adjustments of the computed total, beside the lines: the row of a type and its line are the same adjustment line (R-BUD-52).
  if (line === ADJUSTMENTS_LINE) return at(levels, a.keys.type) === '' ? undefined : { nature, role: 'direct', line: '', type: at(levels, a.keys.type), category: a.rules.adjustment };
  const node = { nature, line: line.toUpperCase() === TOTAL_LINE ? TOTAL_LINE : line, type: at(levels, a.keys.type), category: at(levels, a.keys.category) };
  if (row.path[row.path.length - 1] === ADJUSTMENT_LEAF) return { ...node, role: 'adjust' };
  // The line of the adjustments of the computed total: under its type, in the reserved category.
  if (row.role === 'direct') return nature === 'computed' && isAdjustmentCategory(a.rules, node.category) && row.items.length === 0 ? { ...node, role: 'direct' } : undefined;
  return { ...node, role: 'rollup' };
}

/** The type the view is filtered by, as the rules read it: one type chosen, else every type. */
export function filterOfModel(a: AdjustContext, model: PivotModel): string {
  const chosen = a.keys.type === '' ? [] : model.state.filter[a.keys.type] ?? [];
  return chosen.length === 1 ? chosen[0]! : a.rules.scopes.all;
}

/** The cell of a row and column as the use cases of the adjustments take it. */
export function subtotalCell(a: AdjustContext, model: PivotModel, row: PivotRow, index: number, typed: unknown): SubtotalCell | undefined {
  const node = nodeOfRow(a, model, row);
  const column = model.columns[index];
  if (!node || !column) return undefined;
  const month: MonthKey | null = column.kind === 'month' && column.start ? column.start : null;
  return {
    project: model.projectId, node, path: row.role === 'rollup' ? rowPlace(model, row) : row.label, month, filter: filterOfModel(a, model), filtered: model.kept !== null,
    totalShown: model.rows.some((candidate) => candidate.role === 'total' && candidate.nature === node.nature), shown: month ? cellAmount(model, row, index) : undefined, typed,
  };
}

export interface AdjustHost {
  /** Opens the window of a total typed; the interface saves with what the user answers. */
  ask(cell: SubtotalCell, window: SubtotalWindow | TotalWindow): void;
  /** Opens the window of an adjustment of the computed total. */
  edit(projectId: string, id: string): void;
  inform(title: string, text: string): void;
  note(text: string): void;
}

/** The columns a total is typed in: one month; a column of several months answers with its refusal. */
const TYPED_KINDS: readonly string[] = ['month', 'past', 'annual', 'yearTotal', 'before', 'after', 'notDated'];

/** F-BUD-26, F-BUD-29: the extension the grid asks for the cells of the adjustments. */
export function adjustExtension(host: AdjustHost): CellExtension {
  const marks = new WeakMap<PivotModel, ReturnType<typeof offTargetMarks>>();
  return {
    id: 'budget-adjust',
    takes(services, model, row, index) {
      const a = adjustContext(services);
      const node = a ? nodeOfRow(a, model, row) : undefined;
      if (!a || !node || model.readOnly) return undefined;
      // The line of the adjustments of the computed total: typed nowhere but in its total; a double click opens its window (F-BUD-27).
      const totalLine = node.role === 'direct';
      if (!totalLine && cellRoute(a, node) === 'entry') return undefined;
      const column = model.columns[index];
      if (!column || !TYPED_KINDS.includes(column.kind)) return undefined;
      // R-BUD-47, R-BUD-55 (1): a column of several months is refused with its own words when it is typed.
      // F-BUD-27, F-BUD-30: a line that holds an adjustment is typed in its total; it says so, and a double click shows the adjustment.
      const line = node.role === 'adjust';
      const kit = totalLine || line ? textKit(services, a, model.projectId) : undefined;
      if (column.kind !== 'month' || !column.start) return totalLine ? undefined : line ? { locked: kit!.say('ADJ_MONTHLY_ONLY') } : {};
      const hint = rowHint(services, model.projectId, node);
      const locked = totalLine ? kit!.say('ADJ_LINE_TYPED') : line ? hint : undefined;
      // R-BUD-51: under a filter by work item the rows shown carry no mark.
      if (model.kept !== null) return { hint, marked: false, locked };
      let held = marks.get(model);
      if (!held) marks.set(model, (held = offTargetMarks(services, model.projectId, filterOfModel(a, model))));
      return { hint, marked: held.has(node, column.start), locked };
    },
    typed(services, model, inputs, others) {
      const a = adjustContext(services);
      if (!a) return [];
      const kit = textKit(services, a, model.projectId);
      // R-BUD-60: a gesture of several cells writes no total (refusesGesture refused it when it changes one): its totals are left as they are.
      // R-BUD-77 (Bmx_Text.PasteReport, V-222): the cells of the computed total are counted in the report, its other cells are written.
      if (inputs.length > 1 || others) {
        return inputs.flatMap((input) => {
          const node = nodeOfRow(a, model, input.row);
          return node?.role === 'total' && node.nature === 'computed' ? [{ rowId: input.row.id, column: input.index, reason: kit.say('ADJ_ONE_AT_A_TIME'), outcome: 'left' as const }] : [];
        });
      }
      const input = inputs[0]!;
      // R-BUD-52: the line of the adjustments of the computed total is typed in its total.
      if (nodeOfRow(a, model, input.row)?.role === 'direct') return [{ rowId: input.row.id, column: input.index, reason: kit.say('ADJ_LINE_TYPED') }];
      const cell = subtotalCell(a, model, input.row, input.index, input.value === null ? '' : { cents: input.value });
      if (!cell) return [];
      const asked = subtotalQuestion(services, cell);
      if (asked.kind === 'refused') return [{ rowId: input.row.id, column: input.index, reason: asked.message }];
      const answered = [{ rowId: input.row.id, column: input.index, reason: '', outcome: 'answered' as const }];
      if (asked.kind === 'done') { if (asked.note) host.note(asked.note); return answered; }
      // A removal that asks nothing is written at once; the rest opens its window.
      const { window: shown } = asked;
      if (shown.removing && !shown.asksReason && !('types' in shown && shown.types.length > 0)) {
        const saved = saveSubtotal(services, cell, {});
        return saved.kind === 'refused' ? [{ rowId: input.row.id, column: input.index, reason: saved.message }] : [];
      }
      host.ask(cell, shown);
      return answered;
    },
    // R-BUD-60: a gesture of several cells that puts another value into a total is refused whole; a block blanked leaves its totals to the rest of the gesture.
    refusesGesture(services, model, inputs, others) {
      const a = adjustContext(services);
      if (!a || (inputs.length <= 1 && !others)) return undefined;
      const reaches = inputs.some((input) => {
        const node = nodeOfRow(a, model, input.row);
        if (!node || input.value === null) return false;
        return node.role === 'direct' ? input.value !== cellAmount(model, input.row, input.index) : isPastedTotal(a.rules, node, cellAmount(model, input.row, input.index), input.value);
      });
      return reaches ? textKit(services, a, model.projectId).say('GRP_PASTE') : undefined;
    },
    // R-BUD-75, F-BUD-06 (Bmx_View.m_canType, the total shown aside): a view that shows the computed scenario, in the
    // currency of the project, open for writing, without a filter by work item.
    typesTotal: (services, model, shows) => adjustContext(services) !== undefined && shows.computed && !model.display?.converted && !model.readOnly && model.kept === null && model.projectId !== '',
    // R-BUD-51, R-BUD-61: the adjustments off their total typed, among the scenarios shown.
    notice: (services, model, shows) => offTargetNoticeOf(services, model.projectId, (nature) => (nature === 'computed' ? shows.computed : nature === 'actual' ? shows.typed : false), model.kept !== null),
    // R-BUD-46 (Bmx_CellList.RunGesture -> Bmx_Adjust.EditAdjustment): "Open" on the line of an adjustment, in the list of a cell.
    opensEntry(services, model, entry) {
      const a = adjustContext(services);
      if (!a || !entry.adjustment || !entry.id) return false;
      // The adjustment of the computed total has its window; a subtotal typed says what its line holds.
      if (entry.adjustment === 'total') { host.edit(model.projectId, entry.id); return true; }
      const row = model.rows.find((candidate) => candidate.entries.some((held) => held.id === entry.id) && nodeOfRow(a, model, candidate)?.role === 'adjust');
      const node = row ? nodeOfRow(a, model, row) : undefined;
      if (!node) return false;
      const facts = lineFacts(services, model.projectId, node, entry.month, filterOfModel(a, model));
      host.inform(facts.title, facts.text);
      return true;
    },
    opened(services, model, row, index) {
      const a = adjustContext(services);
      const node = a ? nodeOfRow(a, model, row) : undefined;
      const column = model.columns[index];
      if (!a || !node || !column) return false;
      const month = column.kind === 'month' && column.start ? column.start : null;
      if (node.role === 'direct' && month) {
        const found = totalRecordAt(services, model.projectId, node.type, month, model.rows.some((candidate) => candidate.role === 'total' && candidate.nature === 'computed'));
        if ('id' in found) host.edit(model.projectId, found.id); else host.inform(services.i18n.t('adjust.facts.title'), found.message);
        return true;
      }
      if (node.role !== 'adjust') return false;
      const facts = lineFacts(services, model.projectId, node, column.kind === 'month' && column.start ? column.start : null, filterOfModel(a, model));
      host.inform(facts.title, facts.text);
      return true;
    },
  };
}
