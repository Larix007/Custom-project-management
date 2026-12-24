// Tier 1 as use cases (Tracker Bmx_Adjust.TypeTotal / AskTotal / EditAt,
// Bud_Adjustments.WriteAdjustment; F-BUD-26..28, R-BUD-47..52): a total of
// the computed scenario typed for a month creates, changes or removes the
// adjustment that holds the difference, with a reason. Each gesture is one
// entry of the history. The controls run in the order of the original.
import { ok, refused, type Refusal, type Result } from '../../domain/model/records';
import type { AdjustCode } from '../../domain/budget-adjust/messages';
import { isAllScope, same } from '../../domain/budget-adjust/model';
import { recordText, scopeCaption, stateText, targetText, totalNotes } from '../../domain/budget-adjust/texts';
import {
  allScopeRecord, baseTotal, difference, monthRecords, recalculated, recordById, recordOf, removes, resolveScope, scopeTotal, typeUnderAll, writeProblem, type AdjRecord,
} from '../../domain/budget-adjust/total';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean } from '../../domain/util/text';
import type { BudgetServices } from '../budget/context';
import { typedAmount } from '../budget/entries';
import type { Writer } from '../ports/store';
import { adjustContext, isConverted, readProject, recordOfRow, textKit, type AdjustContext } from './context';

export const ADJUST_COMMAND = 'budget.adjust';

/** What a gesture answers: done (with what to say), refused, or a window to fill. */
export type AdjustOutcome<W> =
  | { kind: 'done'; note?: string; changed: boolean }
  | { kind: 'refused'; message: string }
  | { kind: 'ask'; window: W };

export interface TotalCell {
  project: string;
  /** Null: a column of several months, or what is not dated. */
  month: MonthKey | null;
  /** The type the view is filtered by ('' or the "all" scope: every type). */
  filter: string;
  /** False when the cell takes nothing: a filter by item, a view that hides the computed scenario. */
  open?: boolean;
  typed: unknown;
}

export interface TotalWindow {
  title: string;
  notes: string[];
  /** The types to choose among ([] when the type is fixed). */
  types: string[];
  type: string;
  typeLabel: string;
  removing: boolean;
  /** The reason is asked (not when removing). */
  asksReason: boolean;
  reason: string;
  okCaption: string;
}

export const refusal = (code: string, message: string): Refusal => ({ code, message });
const no = <W>(message: string): AdjustOutcome<W> => ({ kind: 'refused', message });
const note = <W>(message: string): AdjustOutcome<W> => ({ kind: 'done', note: message, changed: false });

/** The filter as the rules read it: the "all" scope, or a type of the vocabulary. */
export const filterOf = (a: AdjustContext, filter: string): string => (isAllScope(a.rules, filter) ? a.rules.scopes.all : a.rules.types.find((type) => same(type, filter)) ?? a.rules.scopes.all);

/** Bud_Adjustments.WriteAdjustment: one row per project, type and month: the first is rewritten, its twins deleted; `amount` null removes them all. */
export function writeTotalRow(services: BudgetServices, w: Writer, a: AdjustContext, projectId: string, type: string, month: MonthKey, amount: Cents | null, target: Cents | null, scope: string, reason: string): void {
  const { ctx, options, rules } = a;
  const { entity, fields, sourceList } = ctx.options.ledger;
  const problem = writeProblem(rules, rules.types.length === 0 ? '-' : type, month, rules.types.length === 0 ? rules.scopes.all : scope, reason, amount === null);
  if (problem && !(rules.types.length === 0 && problem === 'ADJ_NEEDS_TYPE')) w.refuse(problem, textKit(services, a, projectId).say(problem as AdjustCode));
  const twins = readProject(services, adjustContext(services, w) ?? a, projectId).rows.filter((row) => row.kind === 'total' && row.month === month && same(row.dims[a.keys.type] ?? '', type));
  if (amount === null) { twins.forEach((row) => w.remove(entity, row.id)); return; }
  const values: Record<string, unknown> = {
    [fields.project]: projectId, [fields.scenario]: a.scenario.computed, [fields.month]: month, [fields.amount]: amount, [fields.target!]: target,
    [fields.sourceReference!]: resolveScope(rules, scope, type), [fields.comments!]: clean(reason), [fields.source!]: ctx.lists.withRole(sourceList!, options.sourceRole)[0]?.value ?? '',
  };
  for (const dimension of ctx.options.ledger.dimensions) values[dimension.field] = dimension.key === a.keys.type ? type : dimension.key === a.keys.category ? rules.adjustment : '';
  if (options.fields?.updatedBy) values[options.fields.updatedBy] = services.user();
  if (options.fields?.updatedOn) values[options.fields.updatedOn] = services.clock();
  if (twins[0]) w.update(entity, twins[0].id, values); else w.insert(entity, values);
  twins.slice(1).forEach((row) => w.remove(entity, row.id));
}

interface Decided { a: AdjustContext; month: MonthKey; filter: string; blank: boolean; typed: Cents; chooses: boolean; type: string; removing: boolean; existing?: AdjRecord; records: AdjRecord[]; entries: ReturnType<typeof readProject>['entries'] }

/** Bmx_Adjust.TypeTotal then AskTotal: the controls in their order, down to what the window shows. */
function decide(services: BudgetServices, cell: TotalCell): Decided | AdjustOutcome<TotalWindow> {
  const a = adjustContext(services);
  if (!a) return no(services.i18n.t('adjust.ADJ_CLOSED'));
  const kit = textKit(services, a, cell.project);
  if (cell.month === null) return no(kit.say('ADJ_MONTHLY_ONLY'));
  const lock = services.store.readOnly();
  if (lock.on) return no(lock.reason ?? kit.say('ADJ_CLOSED'));
  if (cell.open === false || isConverted(services, cell.project)) return no(kit.say('ADJ_CLOSED'));
  const typed = typedAmount(cell.typed);
  if (typed.refusal) return no(kit.say('ADJ_NOT_NUMERIC'));
  const blank = typed.amount === null;
  const amount = typed.amount ?? 0;
  const reading = readProject(services, a, cell.project);
  if (reading.noRate) return no(kit.say('GRP_NO_RATE'));
  const { records, entries } = reading;
  const filter = filterOf(a, cell.filter);
  const underAll = isAllScope(a.rules, filter);
  const single = a.rules.types.length === 0;
  const chooses = underAll && !single && !allScopeRecord(a.rules, records, cell.month);
  const type = single ? '' : underAll ? typeUnderAll(a.rules, records, cell.month) : filter;
  const existing = recordOf(records, type, cell.month);
  const base = baseTotal(a.rules, entries, cell.month, filter, type);
  const month = kit.month(cell.month);
  let removing = false;
  if (blank) {
    if (monthRecords(records, cell.month).length === 0 || (!underAll && !existing) || (single && !existing)) return note(kit.say('ADJ_NOTHING_TO_REMOVE', { month }));
    if (chooses) return note(kit.say('ADJ_NOTHING_UNDER_ALL', { month, caption: scopeCaption(kit, a.rules, filter) }));
    removing = true;
  } else if (chooses) {
    if (amount === scopeTotal(a.rules, entries, cell.month, filter)) return note(kit.say('ADJ_NONE_NEEDED', { amount: kit.money(amount), month }));
  } else if (removes(false, amount, base)) {
    if (!existing) return note(kit.say('ADJ_NONE_NEEDED', { amount: kit.money(amount), month }));
    removing = true;
  }
  return { a, month: cell.month, filter, blank, typed: amount, chooses, type, removing, existing, records, entries };
}

const isDecided = (value: Decided | AdjustOutcome<TotalWindow>): value is Decided => 'a' in value;

/** F-BUD-26, R-BUD-50: what typing a total of the computed scenario asks: a refusal, a note, or the window with its notes. */
export function totalQuestion(services: BudgetServices, cell: TotalCell): AdjustOutcome<TotalWindow> {
  const d = decide(services, cell);
  if (!isDecided(d)) return d;
  const kit = textKit(services, d.a, cell.project);
  const notes = totalNotes(kit, d.a.rules, d.entries, d.records, { month: d.month, filter: d.filter, type: d.type, chooses: d.chooses, removing: d.removing, blank: d.blank, typed: d.typed });
  return {
    kind: 'ask',
    window: {
      title: kit.say('ADJ_T1_TITLE', { month: kit.month(d.month) }), notes, types: d.chooses ? [...d.a.rules.types] : [], type: d.type, typeLabel: kit.say('ADJ_T1_TYPE_FIELD'),
      removing: d.removing, asksReason: !d.removing, reason: d.removing ? '' : d.existing?.reason ?? '', okCaption: kit.say(d.removing ? 'ADJ_REMOVE' : 'ADJ_SAVE'),
    },
  };
}

/** F-BUD-26: the window confirmed: the adjustment is written or removed, in one entry of the history. */
export function saveTotal(services: BudgetServices, cell: TotalCell, answer: { type?: string; reason?: string }): AdjustOutcome<never> {
  const d = decide(services, cell);
  if (!isDecided(d)) return d as AdjustOutcome<never>;
  const { a } = d;
  const kit = textKit(services, a, cell.project);
  const month = kit.month(d.month);
  let { type, removing } = d;
  let noneNeeded = false;
  if (d.chooses) {
    type = a.rules.types.find((known) => same(known, answer.type ?? '')) ?? type;
    const base = baseTotal(a.rules, d.entries, d.month, d.filter, type);
    if (removes(false, d.typed, base)) {
      if (!recordOf(d.records, type, d.month)) noneNeeded = true;
      removing = true;
    }
  }
  if (noneNeeded) return { kind: 'done', changed: false, note: kit.say('ADJ_NONE_NEEDED_AS', { amount: kit.money(d.typed), month, type }) };
  const reason = clean(answer.reason);
  if (!removing && reason === '') return no(kit.say('ADJ_REASON_REQUIRED'));
  const base = baseTotal(a.rules, d.entries, d.month, d.filter, type);
  const result = services.store.tryTx({ label: services.i18n.t(removing ? 'adjust.gesture.remove' : 'adjust.gesture.total', { month }), command: ADJUST_COMMAND }, (w) => {
    if (removing) writeTotalRow(services, w, a, cell.project, type, d.month, null, null, d.filter, '');
    else writeTotalRow(services, w, a, cell.project, type, d.month, difference(d.typed, base), d.typed, d.filter, reason);
  });
  return result.ok ? { kind: 'done', changed: true } : no(result.refusal.message);
}

export interface EditWindow {
  id: string;
  title: string;
  notes: string[];
  fieldLabel: string;
  /** The total typed, as text ('' when none reads). */
  target: string;
  reason: string;
  /** Why nothing can be changed ('' when it can): the facts are shown with it. */
  locked: string;
  removeQuestion: string;
  /** F-BUD-31 (improved): set when the adjustment is off the total typed: what "recalculate" would do. */
  drift?: string;
}

interface Found { a: AdjustContext; record: AdjRecord; reading: ReturnType<typeof readProject>; project: string }

function find(services: BudgetServices, projectId: string, id: string, reader?: Writer): Found | undefined {
  const a = adjustContext(services, reader);
  if (!a) return undefined;
  const reading = readProject(services, a, projectId);
  const record = recordById(reading.records, id);
  return record ? { a, record, reading, project: projectId } : undefined;
}

/** The adjustment of a type and month, for a double click on its line (Bmx_Adjust.EditAt). */
export function totalRecordAt(services: BudgetServices, projectId: string, type: string, month: MonthKey, totalShown = true): { id: string } | { message: string } {
  const a = adjustContext(services);
  if (!a) return { message: '' };
  const kit = textKit(services, a, projectId);
  const record = recordOf(readProject(services, a, projectId).records, type, month);
  return record ? { id: record.id } : { message: kit.say('ADJ_NO_ADJUSTMENT', { month: kit.month(month), type, hint: totalShown ? '' : kit.say('ADJ_TOTAL_HINT') }) };
}

/** F-BUD-27, R-BUD-52: the window of an adjustment of the computed total: its facts, its state, what can be changed. */
export function editQuestion(services: BudgetServices, projectId: string, id: string): AdjustOutcome<EditWindow> {
  const found = find(services, projectId, id);
  if (!found) return no(services.i18n.t('adjust.ADJ_GONE'));
  const { a, record, reading } = found;
  const kit = textKit(services, a, projectId);
  const lock = services.store.readOnly();
  const locked = lock.on ? lock.reason ?? kit.say('ADJ_CLOSED') : isConverted(services, projectId) ? kit.say('ADJ_CLOSED') : reading.noRate ? kit.say('GRP_NO_RATE') : '';
  const moved = recalculated(a.rules, record, reading.entries);
  return {
    kind: 'ask',
    window: {
      id, title: kit.say('ADJ_EDIT_TITLE', { type: record.type, month: kit.month(record.month) }),
      notes: [kit.say('ADJ_EDIT_AMOUNT', { record: recordText(kit, record) }), targetText(kit, a.rules, record), stateText(kit, a.rules, record, reading.entries)],
      fieldLabel: kit.say('ADJ_EDIT_FIELD', { currency: kit.money(0).split(' ').slice(1).join(' ') }), target: record.target === null ? '' : (record.target / 100).toFixed(2), reason: record.reason, locked,
      removeQuestion: kit.say('ADJ_EDIT_REMOVE_Q', { record: recordText(kit, record), month: kit.month(record.month) }),
      drift: moved ? kit.say('ADJ_DRIFT', { drift: kit.money(moved.drift), amount: kit.money(moved.amount), target: kit.money(record.target ?? 0) }) : undefined,
    },
  };
}

function mayChange(services: BudgetServices, found: Found): string {
  const kit = textKit(services, found.a, found.project);
  const lock = services.store.readOnly();
  if (lock.on) return lock.reason ?? kit.say('ADJ_CLOSED');
  if (isConverted(services, found.project)) return kit.say('ADJ_CLOSED');
  return found.reading.noRate ? kit.say('GRP_NO_RATE') : '';
}

/** F-BUD-27: the total typed again in the window of an adjustment: its computed total removes it, anything else rewrites it under its scope. */
export function saveEdit(services: BudgetServices, projectId: string, id: string, typed: unknown, reason: string): AdjustOutcome<never> {
  const found = find(services, projectId, id);
  if (!found) return no(services.i18n.t('adjust.ADJ_GONE'));
  const { a, record, reading } = found;
  const kit = textKit(services, a, projectId);
  const locked = mayChange(services, found);
  if (locked) return no(locked);
  const amount = typedAmount(typed);
  if (amount.refusal || amount.amount === null) return no(kit.say('ADJ_EDIT_NOT_NUMBER'));
  const base = scopeTotal(a.rules, reading.entries, record.month, record.scope, record.type);
  const removing = removes(false, amount.amount, base);
  if (!removing && clean(reason) === '') return no(kit.say('ADJ_REASON_REQUIRED'));
  const month = kit.month(record.month);
  const result = services.store.tryTx({ label: services.i18n.t(removing ? 'adjust.gesture.remove' : 'adjust.gesture.total', { month }), command: ADJUST_COMMAND }, (w) => {
    writeTotalRow(services, w, a, projectId, record.type, record.month, removing ? null : difference(amount.amount!, base), removing ? null : amount.amount, record.scope, reason);
  });
  if (!result.ok) return no(result.refusal.message);
  return { kind: 'done', changed: true, note: removing ? kit.say('ADJ_EDIT_REMOVED', { amount: kit.money(amount.amount), month }) : undefined };
}

/** F-BUD-28: the adjustment removed: the total of its month comes back to the one computed. */
export function removeTotal(services: BudgetServices, projectId: string, id: string): AdjustOutcome<never> {
  const found = find(services, projectId, id);
  if (!found) return no(services.i18n.t('adjust.ADJ_GONE'));
  const locked = mayChange(services, found);
  if (locked) return no(locked);
  const { a, record } = found;
  const result = services.store.tryTx({ label: services.i18n.t('adjust.gesture.remove', { month: textKit(services, a, projectId).month(record.month) }), command: ADJUST_COMMAND }, (w) => {
    writeTotalRow(services, w, a, projectId, record.type, record.month, null, null, record.scope, '');
  });
  return result.ok ? { kind: 'done', changed: true } : no(result.refusal.message);
}

/** F-BUD-31 (improved): "recalculate": the adjustment takes what brings its total back to the total typed; its target, scope and reason stay. */
export function recalculateTotal(services: BudgetServices, projectId: string, id: string, w?: Writer): AdjustOutcome<never> {
  const found = find(services, projectId, id, w);
  if (!found) return no(services.i18n.t('adjust.ADJ_GONE'));
  const { a, record, reading } = found;
  const kit = textKit(services, a, projectId);
  const locked = mayChange(services, found);
  if (locked) return no(locked);
  const moved = recalculated(a.rules, record, reading.entries);
  if (!moved) return note(services.i18n.t('adjust.recalculate.none'));
  // What the lines now add up to is the total typed: the adjustment has nothing left to hold (R-BUD-48).
  const write = (writer: Writer): void => writeTotalRow(services, writer, a, projectId, record.type, record.month, moved.amount === 0 ? null : moved.amount, record.target, record.scope, record.reason);
  if (w) { write(w); return { kind: 'done', changed: true }; }
  const result = services.store.tryTx({ label: services.i18n.t('adjust.gesture.recalculate', { month: kit.month(record.month) }), command: ADJUST_COMMAND }, write);
  return result.ok ? { kind: 'done', changed: true, note: services.i18n.t('adjust.recalculate.done', { amount: kit.money(moved.amount), target: kit.money(record.target ?? 0) }) } : no(result.refusal.message);
}

export { recordOfRow };
