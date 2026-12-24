// The draft of the baseline typed by hand (Tracker Bmx_BaselineEdit,
// Dom_BaselineEdit; F-BUD-33, R-PLN-38, R-BUD-82): only the open revision
// takes amounts, on its lines, one month at a time and one level per month;
// an approved version, and a chosen version on display, are read-only. A
// gesture of several cells (a paste, a fill) is written whole or not at all,
// as ONE entry of the history; the first cell refused is named.
import { cellProblem, draftProblem, doubleClickText, pasteProblem, twinRows, type DraftCell } from '../../domain/budget-versions/draft';
import { conflictProblem, entryProblem, lineKeyOf, type LedgerEntry } from '../../domain/budget/entries';
import { monthLabel } from '../../domain/budget/periods';
import { msg } from '../../domain/planning/messages';
import { chosenVersionProblem, currentNumber, draftNumber } from '../../domain/planning/revision';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean } from '../../domain/util/text';
import type { BudgetServices } from '../budget/context';
import { typedAmount } from '../budget/entries';
import { lineText, natureOf, projectEntries } from '../budget/ledger';
import { refusalText } from '../i18n/i18n';
import { sayer as planSayer } from '../planning/context';
import { isTypedRow, sayer, VERSION_COMMAND, versionContext, versionRows, versionsOf, type VersionContext, type VersionInfo } from './context';

export interface DraftState {
  /** The number of the open draft (0: none). */
  draft: number;
  draftId: string;
  current: number;
  /** Why the baseline takes nothing now ('' when the draft takes amounts). */
  problem: string;
}

/** R-BUD-82: whether the baseline of a project takes amounts now; `chosen` is the version on display (0: the active one). */
export function draftState(services: BudgetServices, projectId: string, chosen = 0): DraftState {
  const v = versionContext(services);
  if (!v) return { draft: 0, draftId: '', current: 0, problem: planSayer(services)(msg('BL_NO_TABLES')) };
  const versions = versionsOf(v, projectId);
  const draft = draftNumber(versions);
  const current = currentNumber(versions);
  const chosenText = chosen > 0 ? planSayer(services)(chosenVersionProblem(chosen)!) : '';
  const lock = services.store.readOnly();
  const problem = draftProblem(sayer(services, v), draft, current, chosen, chosenText) || (lock.on ? lock.reason ?? '' : '');
  return { draft, draftId: versions.find((version) => version.number === draft)?.id ?? '', current, problem };
}

/** A cell of the snapshot scenario a gesture types into. */
export interface DraftInput {
  /** The dimensions of the line (undefined: a row that adds up others). */
  dims?: Record<string, string>;
  /** Null: a column of several months, or what is not dated. */
  month: MonthKey | null;
  typed: unknown;
  /** How the row reads, to name it in a refusal. */
  label?: string;
}

export type DraftOutcome = { kind: 'written'; written: number; deleted: number } | { kind: 'refused'; message: string } | { kind: 'unchanged' };

interface Slot { input: DraftInput; entry: LedgerEntry; amount: Cents | null; rows: { id: string; amount: Cents; item: string; typed: boolean }[] }

const isAdjustmentLine = (v: VersionContext, dims: Record<string, string>): boolean =>
  v.rules.category !== '' && v.rules.adjustment !== '' && clean(dims[v.rules.category]).toUpperCase() === v.rules.adjustment.toUpperCase();

function slotOf(v: VersionContext, projectId: string, draft: VersionInfo, input: DraftInput, held: ReturnType<typeof versionRows>): Slot {
  const dims: Record<string, string> = {};
  for (const dimension of v.ctx.options.ledger.dimensions) dims[dimension.key] = clean(input.dims?.[dimension.key]);
  const entry: LedgerEntry = { scenario: v.scenario.snapshot, dims, month: input.month, amount: 0, version: draft.id };
  const key = lineKeyOf(v.ctx.options, dims);
  // The rows of the line and month (two rows of one line and month are twins: the cell shows their sum).
  const itemKey = v.rules.item;
  const sameLine = (row: (typeof held)[number]): boolean => row.month === input.month && lineKeyOf(v.ctx.options, row.dims) === key;
  const typed = typedAmount(input.typed);
  return { input, entry, amount: typed.amount, rows: held.filter(sameLine).map((row) => ({ id: row.id, amount: row.amount, item: clean(row.dims[itemKey] ?? ''), typed: isTypedRow(v, row) })) };
}

/**
 * F-BUD-33, R-BUD-82: the cells typed into the draft. `others` is true when
 * the same gesture also changes rows of another scenario (refused: the
 * baseline is pasted on its rows alone). Every cell is checked before
 * anything is written; the first refusal is named with its month and line.
 */
export function typeDraft(services: BudgetServices, projectId: string, inputs: readonly DraftInput[], options: { chosen?: number; others?: boolean } = {}): DraftOutcome {
  const v = versionContext(services);
  const state = draftState(services, projectId, options.chosen ?? 0);
  if (!v || state.problem !== '') return { kind: 'refused', message: state.problem };
  const say = sayer(services, v);
  const draft = versionsOf(v, projectId).find((version) => version.id === state.draftId)!;
  const held = versionRows(v, projectId, draft.id);
  const all = projectEntries(v.ctx, projectId, { includeHidden: true }).filter((entry) => natureOf(v.ctx, entry.scenario) === 'snapshot' && entry.version === draft.id);
  const named = (input: DraftInput, reason: string): string => (inputs.length > 1 && input.month
    ? say('VER_CELL_NAMED', { month: monthLabel(input.month), line: input.label ?? lineText(v.ctx, input.dims ?? {}), reason }) : reason);
  const changed: Slot[] = [];
  let firstRefusal = '';
  for (const input of inputs) {
    const slot = input.dims ? slotOf(v, projectId, draft, input, held) : undefined;
    const stored = slot && slot.rows.length > 0 ? slot.rows.reduce((sum, row) => sum + row.amount, 0) : null;
    const typed = typedAmount(input.typed);
    // A cell that already shows what is typed changes nothing: it is never refused.
    if (slot && !typed.refusal && typed.amount === stored) continue;
    if (!slot && !typed.refusal && typed.amount === null) continue;
    const others = slot ? all.filter((entry) => !slot.rows.some((row) => row.id === entry.id)) : [];
    const cell: DraftCell = {
      entryRow: !!slot, adjustmentLine: !!slot && isAdjustmentLine(v, slot.entry.dims), monthColumn: input.month !== null,
      editable: !slot || typed.amount === null || conflictProblem(v.ctx.options, slot.entry, others) === null, typed: typed.refusal ? input.typed : typed.amount ?? '',
    };
    const problem = cellProblem(cell);
    let reason = problem ? say(problem) : '';
    if (!reason && slot && typed.amount !== null) {
      const place = entryProblem(v.ctx.options, v.ctx.lists, slot.entry, v.ctx.lists.label(v.ctx.options.scenarios.list, v.scenario.snapshot));
      if (place) reason = refusalText(services.i18n, place);
    }
    if (reason) { if (firstRefusal === '') firstRefusal = named(input, reason); continue; }
    if (slot) changed.push(slot);
  }
  const refusal = pasteProblem(say, changed.length + (firstRefusal === '' ? 0 : 1), options.others === true, firstRefusal);
  if (refusal !== '') return { kind: 'refused', message: inputs.length === 1 && !options.others ? firstRefusal : refusal };
  if (changed.length === 0) return { kind: 'unchanged' };
  const { entity, fields, dimensions, sourceList, sourceRoles } = v.ctx.options.ledger;
  const entered = fields.source && sourceList && sourceRoles ? v.ctx.lists.withRole(sourceList, sourceRoles.entered)[0]?.value ?? '' : undefined;
  let written = 0;
  let deleted = 0;
  const result = services.store.tryTx({ label: services.i18n.t('versions.gesture.type', { version: draft.number, count: changed.length }), command: VERSION_COMMAND }, (w) => {
    for (const slot of changed) {
      const twins = twinRows(slot.rows.map((row) => ({ id: row.id, key: 'cell', item: row.item })), 'cell');
      if (slot.amount === null) { slot.rows.forEach((row) => w.remove(entity, row.id)); deleted += 1; continue; }
      const source = entered === undefined ? {} : { [fields.source!]: entered };
      if (twins.keep) {
        // R-BUD-82: the cell shows the sum of its rows: the first keeps the amount typed, the others go; two items give the row to their line.
        const itemField = dimensions.find((dimension) => dimension.key === v.rules.item)?.field;
        w.update(entity, twins.keep, { [fields.amount]: slot.amount, ...source, ...(twins.itemsDiffer && itemField ? { [itemField]: '' } : {}) });
        twins.remove.forEach((id) => w.remove(entity, id));
      } else {
        const values: Record<string, unknown> = { [fields.project]: projectId, [fields.scenario]: v.scenario.snapshot, [fields.month]: slot.entry.month, [fields.amount]: slot.amount, [v.versionField]: draft.id, ...source };
        for (const dimension of dimensions) if (slot.entry.dims[dimension.key] !== '') values[dimension.field] = slot.entry.dims[dimension.key];
        w.insert(entity, values);
      }
      written += 1;
    }
  });
  return result.ok ? { kind: 'written', written, deleted } : { kind: 'refused', message: say('VER_NOTHING_WRITTEN', { reason: result.refusal.message }) };
}

/** F-BUD-33: what a double click on a cell of the baseline says: how the draft is typed, else that a version is frozen. */
export function baselineCellText(services: BudgetServices, projectId: string, chosen: number, isLine: boolean): string {
  const v = versionContext(services);
  if (!v) return '';
  const state = draftState(services, projectId, chosen);
  return doubleClickText(sayer(services, v), state.draft, chosen === 0 || chosen === state.draft, isLine);
}
