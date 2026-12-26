// Writing the ledger (R-BUD-09..13, R-BUD-17, R-BUD-20..25): one pipeline for
// the form, the grid, a paste and an import. A gesture is a plan of steps
// (a month and an amount each), written whole or not at all, in one
// transaction and one entry of the history. What needs an answer first (a
// reason for a closed month, a line under a purchase order) is asked for,
// never guessed.
import { entryCounts, futureRefusal, isAmountChange, needsReason, splitRefusal, type TypedAmount } from '../../domain/budget/actuals';
import { businessKey, conflictProblem, entryProblem, inferTopValue, structureKey, type LedgerEntry } from '../../domain/budget/entries';
import { readAmount } from '../../domain/budget/forecast';
import { budgetRefusal, BUDGET_MESSAGES } from '../../domain/budget/messages';
import { closedMonths, monthLabel } from '../../domain/budget/periods';
import type { Refusal } from '../../domain/model/records';
import type { MonthKey } from '../../domain/util/dates';
import { clean, isBlank, textOf } from '../../domain/util/text';
import { lineLabel, rootIdOf } from '../../domain/work/model';
import { refusalText } from '../i18n/i18n';
import type { Writer } from '../ports/store';
import { budgetContext, monthNames, periodContext, type BudgetContext, type BudgetServices } from './context';
import { correctionProblem, writeCorrection } from './corrections';
import { dimensionEntity, dimsOfRec, entryOfRec, isHiddenDims, natureOf, projectEntries, type StoredEntry } from './ledger';
import { coveredLine, ordersCovering, type Coverage } from './orders';
import { alreadySaid, firstTime } from './warnings';

export interface EntryStep {
  project: string;
  scenario: string;
  /** The value of each dimension by its key; a missing top value is inferred (R-BUD-10). */
  dims: Record<string, string>;
  month: MonthKey | null;
  /** Blank deletes; a number of cents ({ cents }) or what was typed (units) otherwise. */
  amount: unknown;
  order?: string;
  sourceReference?: string;
  comments?: string;
  version?: string;
  /** 'key': the row of this line and month (default); 'new': another entry beside it; an id: that row. */
  target?: 'key' | 'new' | { id: string };
}

export interface EntryAnswers {
  /** The reason of a change in a closed month. */
  reason?: string;
  /** True once the user agreed to change a line covered by open orders. */
  underOrder?: boolean;
}

export interface PlanOptions {
  label: string;
  command?: string;
  /** False for an import or a migration: the calendar of periods and the questions concern the gestures of a user. */
  userGesture?: boolean;
  /** The snapshot scenario is written by the revision of its own feature only. */
  allowSnapshot?: boolean;
}

export type PlanOutcome =
  | { kind: 'written'; written: number; deleted: number; ids: string[] }
  | { kind: 'refused'; refusal: Refusal }
  | { kind: 'ask'; question: 'reason'; months: MonthKey[]; changes: { old: TypedAmount; next: TypedAmount }[] }
  | { kind: 'ask'; question: 'underOrder'; coverage: Coverage; line: string };

/** R-BUD-09: the amount typed: blank deletes, a text that is no number is refused, the rest is cents. */
export function typedAmount(value: unknown): { amount: TypedAmount; refusal?: Refusal } {
  if (value !== null && typeof value === 'object' && 'cents' in value) return { amount: (value as { cents: number }).cents };
  if (isBlank(value)) return { amount: null };
  const amount = readAmount(value);
  return amount === null ? { amount: null, refusal: budgetRefusal('BUD_AMOUNT_NOT_NUMERIC') } : { amount };
}

interface Resolved {
  step: EntryStep;
  entry: LedgerEntry;
  amount: TypedAmount;
  row?: StoredEntry;
  oneMonth: boolean;
}

const scenarioLabel = (ctx: BudgetContext): string => ctx.reader.entityDef(ctx.options.ledger.entity)?.fields.find((field) => field.key === ctx.options.ledger.fields.scenario)?.label ?? 'Scenario';

/** R-BUD-11 (1): the project, the item and the line an entry names exist and belong together. */
function placeProblem(ctx: BudgetContext, step: EntryStep): Refusal | null {
  const root = ctx.work?.levels[0];
  if (root && !ctx.reader.table(root.entity).get(step.project)) return budgetRefusal('BUD_PROJECT_MISSING', { project: step.project });
  const projectLabel = root && ctx.work ? lineLabel(ctx.work, { level: root, id: step.project }) : step.project;
  for (const dimension of ctx.options.ledger.dimensions) {
    const id = clean(step.dims[dimension.key]);
    const entity = dimensionEntity(ctx, dimension);
    if (!entity || id === '') continue;
    const rec = ctx.reader.table(entity).get(id);
    if (dimension.kind === 'item') {
      if (!rec) return budgetRefusal('BUD_ITEM_MISSING', { item: dimension.label, id });
      const owner = ctx.work ? rootIdOf(ctx.work, rec) : '';
      if (owner !== '' && owner !== step.project) {
        return budgetRefusal('BUD_ITEM_OTHER_PROJECT', { item: dimension.label, id, owner: root && ctx.work ? lineLabel(ctx.work, { level: root, id: owner }) : owner, project: projectLabel });
      }
    } else {
      const level = ctx.work?.levels.find((candidate) => candidate.entity === entity);
      const parent = rec && level?.parentField ? textOf(rec[level.parentField]) : step.project;
      if (!rec || parent !== step.project) return budgetRefusal('BUD_LINE_MISSING', { line: dimension.label, id, project: projectLabel });
    }
  }
  return null;
}

function normalized(ctx: BudgetContext, step: EntryStep, entries: readonly StoredEntry[]): LedgerEntry {
  const dims: Record<string, string> = {};
  const { dimensions } = ctx.options.ledger;
  for (const dimension of dimensions) {
    const value = clean(step.dims[dimension.key]);
    dims[dimension.key] = dimension.kind === 'value' && dimension.list ? ctx.lists.resolve(dimension.list, value) ?? value : value;
  }
  const top = dimensions[0]!;
  // R-BUD-10: the top value the line already carries in any month, else the default of its list.
  if (dims[top.key] === '') dims[top.key] = inferTopValue(ctx.options, entries, dims) ?? (top.list ? ctx.lists.withRole(top.list, 'default')[0]?.value ?? '' : '');
  return {
    scenario: ctx.lists.resolve(ctx.options.scenarios.list, step.scenario) ?? clean(step.scenario), dims, month: step.month, amount: 0, version: clean(step.version),
    order: step.order,
  };
}

function resolveStep(ctx: BudgetContext, step: EntryStep, entries: StoredEntry[], options: PlanOptions): Resolved | Refusal {
  const typed = typedAmount(step.amount);
  const target = step.target ?? 'key';
  // An orphan line (its item or line gone) can still be emptied by its key.
  if (!(typed.amount === null && !typed.refusal)) {
    const place = placeProblem(ctx, step);
    if (place) return place;
  }
  const nature = natureOf(ctx, step.scenario);
  if (nature === 'computed') return budgetRefusal('BUD_COMPUTED', { scenario: ctx.lists.label(ctx.options.scenarios.list, step.scenario) });
  if (nature === 'snapshot' && !options.allowSnapshot) return budgetRefusal('BUD_SNAPSHOT_LOCKED', { scenario: ctx.lists.label(ctx.options.scenarios.list, step.scenario) });
  const entry = normalized(ctx, step, entries);
  const problem = entryProblem(ctx.options, ctx.lists, entry, scenarioLabel(ctx));
  if (problem) return problem;
  let row: StoredEntry | undefined;
  if (typeof target === 'object') {
    row = entries.find((candidate) => candidate.id === target.id);
    if (!row) return budgetRefusal('BUD_ENTRY_GONE');
  } else if (target === 'key') {
    const key = businessKey(ctx.options, entry);
    const held = entries.filter((candidate) => businessKey(ctx.options, candidate) === key);
    // R-BUD-17: a cell that holds several entries is changed through the form, one entry at a time.
    if (held.length > 1) return splitRefusal(ctx.lists.label(ctx.options.scenarios.list, entry.scenario));
    row = held[0];
  }
  if (typed.refusal) return typed.refusal;
  return { step, entry: { ...entry, id: row?.id, amount: typed.amount ?? 0 }, amount: typed.amount, row, oneMonth: nature === 'actual' };
}

function writeStep(ctx: BudgetContext, w: Writer, item: Resolved): { id?: string; deleted: boolean } {
  const { entity, fields, dimensions, sourceList, sourceRoles } = ctx.options.ledger;
  if (item.amount === null) {
    if (item.row) w.remove(entity, item.row.id);
    return { deleted: !!item.row };
  }
  const notes: Record<string, unknown> = {};
  if (fields.order && item.step.order !== undefined) notes[fields.order] = clean(item.step.order);
  if (fields.sourceReference && item.step.sourceReference !== undefined) notes[fields.sourceReference] = clean(item.step.sourceReference);
  if (fields.comments && item.step.comments !== undefined) notes[fields.comments] = item.step.comments;
  if (item.row) {
    const patch: Record<string, unknown> = { ...notes };
    if (item.row.amount !== item.amount) patch[fields.amount] = item.amount;
    if (Object.keys(patch).length > 0) w.update(entity, item.row.id, patch);
    return { id: item.row.id, deleted: false };
  }
  const values: Record<string, unknown> = { [fields.project]: item.step.project, [fields.scenario]: item.entry.scenario, [fields.month]: item.entry.month, [fields.amount]: item.amount, ...notes };
  for (const dimension of dimensions) if (item.entry.dims[dimension.key] !== '') values[dimension.field] = item.entry.dims[dimension.key];
  if (fields.version && item.entry.version) values[fields.version] = item.entry.version;
  if (fields.source && sourceList && sourceRoles) values[fields.source] = ctx.lists.withRole(sourceList, sourceRoles.entered)[0]?.value;
  return { id: w.insert(entity, values).id, deleted: false };
}

/** The text of a refusal as the workspace words it (the pack keeps its exact messages). */
const worded = (services: BudgetServices, refusal: Refusal): Refusal => ({ ...refusal, message: refusalText(services.i18n, refusal) });

/**
 * R-BUD-11, R-BUD-13: a plan of steps written whole or not at all. The checks
 * run in the order of the original for each step; the first refusal names its
 * month when the plan has several. One reason covers every closed month the
 * gesture changes, and each change gets its line in the journal (R-BUD-25).
 */
export function applyPlan(services: BudgetServices, steps: readonly EntryStep[], options: PlanOptions, answers: EntryAnswers = {}): PlanOutcome {
  const ctx = budgetContext(services);
  if (!ctx) return { kind: 'refused', refusal: budgetRefusal('BUD_ENTRY_GONE') };
  const user = options.userGesture !== false;
  const period = periodContext(services, ctx);
  const pending: { months: MonthKey[]; changes: { old: TypedAmount; next: TypedAmount }[] } = { months: [], changes: [] };
  let ask: PlanOutcome | undefined;
  const result = services.store.tryTx({ label: options.label, command: options.command ?? 'budget.entry' }, (w) => {
    const live = budgetContext(services, w)!;
    const ids: string[] = [];
    let written = 0;
    let deleted = 0;
    const refuse = (refusal: Refusal, month: MonthKey | null, asWorded = false): never => {
      const said = asWorded ? refusal : worded(services, refusal);
      if (steps.length > 1) {
        const wrapped = budgetRefusal('BUD_PLAN_REFUSED', { month: month ?? '', reason: said.message });
        return w.refuse(wrapped.code, refusalText(services.i18n, wrapped), { params: { ...wrapped.params, cause: said.code } });
      }
      return w.refuse(said.code, said.message, { field: said.field, params: said.params });
    };
    for (const step of steps) {
      const entries = projectEntries(live, step.project, { includeHidden: true });
      const resolved = resolveStep(live, step, entries, options);
      if ('code' in resolved) return refuse(resolved, step.month);
      const stored: TypedAmount = resolved.row ? resolved.row.amount : null;
      if (resolved.amount === null && !resolved.row) continue;
      if (user) {
        const future = futureRefusal(live.lists.label(live.options.scenarios.list, resolved.entry.scenario), resolved.oneMonth, resolved.entry.month, resolved.amount === null, period);
        if (future && isAmountChange(stored, resolved.amount)) return refuse(future, step.month);
      }
      if (resolved.amount !== null) {
        // R-BUD-07, R-BUD-15: one level per slot, the hidden entries still in the way.
        const conflict = conflictProblem(live.options, resolved.entry, entries);
        if (conflict) {
          const said = worded(services, conflict.refusal);
          if (!conflict.with.hidden) return refuse({ ...said, params: { ...said.params, hidden: false } }, step.month, true);
          // The sentence added is named with the refusal: whoever words it again says it too.
          const params = { ...said.params, hidden: true, noteKey: 'refusal.BUD_HIDDEN_NOTE', note: BUDGET_MESSAGES.BUD_HIDDEN_NOTE };
          return refuse(worded(services, { ...said, message: `${said.message}\n\n${params.note}`, params }), step.month, true);
        }
      }
      if (user && isAmountChange(stored, resolved.amount)) {
        // R-BUD-90: asked once per line and per session, whatever the answer.
        const line = coveredLine(live, resolved.row ? dimsOfRec(live, resolved.row.rec) : resolved.entry.dims);
        const coverage = resolved.oneMonth || natureOf(live, resolved.entry.scenario) === 'plain' ? ordersCovering(live, line) : null;
        if (coverage && answers.underOrder === undefined && !alreadySaid(services.store, `order:${line}`)) {
          ask = { kind: 'ask', question: 'underOrder', coverage, line };
          return w.refuse('BUD_ASK', 'ask');
        }
        if (coverage) firstTime(services.store, `order:${line}`);
        if (resolved.entry.month && needsReason(resolved.oneMonth, resolved.entry.month, stored, resolved.amount, period)) {
          pending.months.push(resolved.entry.month);
          pending.changes.push({ old: stored, next: resolved.amount });
          const problem = correctionProblem(live, answers.reason ?? 'pending', [resolved.entry.month], monthNames(services));
          if (problem) return refuse(problem, step.month);
          if (answers.reason !== undefined && clean(answers.reason) !== '') {
            writeCorrection(services, live, w, { project: step.project, entry: resolved.entry, month: resolved.entry.month, old: stored, next: resolved.amount, reason: answers.reason });
          }
        }
      }
      const done = writeStep(live, w, resolved);
      if (done.deleted) deleted += 1; else written += 1;
      if (done.id) ids.push(done.id);
    }
    if (pending.months.length > 0 && clean(answers.reason) === '') {
      ask = { kind: 'ask', question: 'reason', months: closedMonths(pending.months, period.stored, period.current, period.rules), changes: pending.changes };
      return w.refuse('BUD_ASK', 'ask');
    }
    return { written, deleted, ids };
  });
  if (ask) return ask;
  if (!result.ok) return { kind: 'refused', refusal: result.refusal };
  return { kind: 'written', ...result.value };
}

/** One amount on one line and month. */
export const saveEntry = (services: BudgetServices, step: EntryStep, options: PlanOptions, answers: EntryAnswers = {}): PlanOutcome => applyPlan(services, [step], options, answers);

/** The direct entries of a line (every month), the hidden ones left where they are (R-BUD-20). */
export function lineEntries(ctx: BudgetContext, projectId: string, probe: Pick<LedgerEntry, 'scenario' | 'dims'>): StoredEntry[] {
  const key = structureKey(ctx.options, probe);
  return projectEntries(ctx, projectId).filter((entry) => structureKey(ctx.options, entry) === key);
}

/**
 * R-BUD-20: Delete Line: every direct entry of the line, in one gesture; a
 * computed line is refused; the closed months of the line ask for ONE reason
 * and write a line of the journal each, oldest month first.
 */
export function deleteLine(services: BudgetServices, projectId: string, probe: Pick<LedgerEntry, 'scenario' | 'dims'>, options: PlanOptions, answers: EntryAnswers = {}): PlanOutcome {
  const ctx = budgetContext(services);
  if (!ctx) return { kind: 'refused', refusal: budgetRefusal('BUD_ENTRY_GONE') };
  if (natureOf(ctx, probe.scenario) === 'computed') return { kind: 'refused', refusal: worded(services, budgetRefusal('BUD_COMPUTED', { scenario: ctx.lists.label(ctx.options.scenarios.list, probe.scenario) })) };
  const entries = lineEntries(ctx, projectId, probe).sort((a, b) => ((a.month ?? '') < (b.month ?? '') ? -1 : 1));
  if (entries.length === 0) return { kind: 'refused', refusal: worded(services, budgetRefusal('BUD_NOT_ENTRY_LINE')) };
  const steps: EntryStep[] = entries.map((entry) => ({ project: projectId, scenario: entry.scenario, dims: entry.dims, month: entry.month, amount: null, version: entry.version, target: { id: entry.id } }));
  return applyPlan(services, steps, { ...options, allowSnapshot: true }, answers);
}

/** R-BUD-17: the cells of a project that hold more than one entry (the grid shows their sum and refuses a typed amount). */
export function splitCells(ctx: BudgetContext, projectId: string): Map<string, number> {
  const counts = entryCounts(ctx.options, projectEntries(ctx, projectId));
  for (const [key, count] of [...counts]) if (count < 2) counts.delete(key);
  return counts;
}

export { entryOfRec, isHiddenDims, monthLabel };
