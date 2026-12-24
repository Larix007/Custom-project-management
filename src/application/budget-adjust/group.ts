// Tiers 2 and 3 as use cases (Tracker Bmx_GroupAdjust.TakesCell / TypeTotal,
// Bud_Adjustments.StageGroupAdjustment; F-BUD-29, F-BUD-30, R-BUD-53..62): a
// subtotal or a total of the project typed for a month. The controls run as
// one ordered chain, each with its message; the adjustment and, for a closed
// month of the actuals, its line of the journal are one entry of the history.
import { futureRefusal, needsReason } from '../../domain/budget/actuals';
import { closedThrough } from '../../domain/budget/periods';
import {
  adjustedType, adjustmentAmount, countedType, decision, isComputedTypeTotal, isLineRow, isTotalGroupRow, isTypedRollup, isTypedTotal, nodeCategory, nodeLine, nodeTotal, settledType,
  takesTyping, writeProblem, type AdjNode,
} from '../../domain/budget-adjust/group';
import type { AdjustCode } from '../../domain/budget-adjust/messages';
import { isAdjustmentCategory, isTotalLine, journalKeyOf, journalLineOf, same, scopeOfLine, storedType } from '../../domain/budget-adjust/model';
import { factsText, figureText, nodeText, placeText, unknownText } from '../../domain/budget-adjust/texts';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean } from '../../domain/util/text';
import { periodContext, type BudgetServices } from '../budget/context';
import { writeCorrection } from '../budget/corrections';
import { typedAmount } from '../budget/entries';
import { dimensionEntity } from '../budget/ledger';
import { refusalText } from '../i18n/i18n';
import type { Writer } from '../ports/store';
import { adjustContext, isConverted, readProject, rowLine, textKit, vocabulary, type AdjustContext } from './context';
import { ADJUST_COMMAND, filterOf, saveTotal, totalQuestion, type AdjustOutcome, type TotalWindow } from './total';

export interface SubtotalCell {
  project: string;
  node: AdjNode;
  /** How the row reads ("P/N 0332 / MANAGED / TOOLING"). */
  path: string;
  /** Null: a column of several months, or what is not dated. */
  month: MonthKey | null;
  /** The type the view is filtered by ('' or the "all" scope: every type). */
  filter: string;
  /** True when the view is filtered by work item (R-BUD-73): no subtotal is typed. */
  filtered?: boolean;
  /** False when the view hides the total of the project (a total by type of the computed scenario needs it). */
  totalShown?: boolean;
  /** What the cell shows; given, it must be what the data adds up to (the view was out of date otherwise). */
  shown?: Cents | null;
  typed: unknown;
}

export interface SubtotalWindow {
  title: string;
  notes: string[];
  removing: boolean;
  asksReason: boolean;
  reasonLabel: string;
  okCaption: string;
}

const no = <W>(message: string): AdjustOutcome<W> => ({ kind: 'refused', message });

interface Decided {
  a: AdjustContext; month: MonthKey; line: string; type: string; category: string; kept: boolean; blank: boolean; typed: Cents; base: Cents; existing: Cents; found: boolean; ids: string[];
  removing: boolean; amount: Cents; closed: boolean;
}

/** The scope of the computed total a total by type stands for (tier 1). */
const tierOne = (cell: SubtotalCell): { project: string; month: MonthKey | null; filter: string; open: boolean; typed: unknown } =>
  ({ project: cell.project, month: cell.month, filter: cell.node.type, open: !cell.filtered, typed: cell.typed });

/** Bmx_GroupAdjust.TakesCell: which rule answers a value typed in the row ('entry' = not a row of the adjustments). */
export function cellRoute(a: AdjustContext, node: AdjNode): 'entry' | 'totalGroup' | 'tierOne' | 'groupedRefused' | 'line' | 'subtotal' {
  if (!takesTyping(a.rules, node) && !(node.role === 'total' && node.nature === 'computed')) return 'entry';
  if (node.role === 'total' && node.nature === 'computed') return 'tierOne';
  if (isTotalGroupRow(node)) return 'totalGroup';
  if (isComputedTypeTotal(a.rules, node)) return 'tierOne';
  if (node.role === 'grouped' && !isTypedTotal(a.rules, node)) return 'groupedRefused';
  if (isLineRow(node)) return 'line';
  return 'subtotal';
}

function decide(services: BudgetServices, cell: SubtotalCell): Decided | AdjustOutcome<SubtotalWindow> {
  const a = adjustContext(services);
  if (!a) return no(services.i18n.t('adjust.GRP_LOCKED'));
  const kit = textKit(services, a, cell.project);
  const { node } = cell;
  // (1) one month at a time; (2) a workspace open for writing; (3) the currency of the project, no filter by item.
  if (cell.month === null) return no(kit.say('ADJ_MONTHLY_ONLY'));
  const lock = services.store.readOnly();
  if (lock.on) return no(lock.reason ?? kit.say('GRP_LOCKED'));
  if (cell.filtered || isConverted(services, cell.project)) return no(kit.say('GRP_LOCKED'));
  // (4) an amount, or a blank.
  const typed = typedAmount(cell.typed);
  if (typed.refusal) return no(kit.say('ADJ_NOT_NUMERIC'));
  // (5) the entries as they are now; an item without a rate makes every total of the computed scenario wrong.
  const reading = readProject(services, a, cell.project);
  if (node.nature === 'computed' && reading.noRate) return no(kit.say('GRP_NO_RATE'));
  // (6) what the node adds up to: the cell must show it.
  const filter = filterOf(a, cell.filter);
  const line = nodeLine(node);
  const counted = countedType(a.rules, node, filter);
  const category = nodeCategory(a.rules, node);
  const total = nodeTotal(a.rules, reading.entries, node.nature, line, counted, clean(node.category), cell.month);
  if (cell.shown !== undefined && (cell.shown ?? 0) !== total) return no(kit.say('GRP_STALE'));
  // (7) the type adjusted: nothing is deduced.
  const resolved = adjustedType(a.rules, node, filter, reading.entries);
  if (resolved.problem) return no(kit.say(resolved.problem));
  const settled = settledType(a.rules, node, filter, resolved.type, reading.entries, category, cell.month);
  if (settled.several) return no(kit.say('GRP_SEVERAL_TYPES', { month: kit.month(cell.month), types: settled.several.join(', ') }));
  // (8) the base, and what the amount typed decides.
  const held = adjustmentAmount(a.rules, reading.entries, node.nature, line, settled.type, category, cell.month);
  const base = total - held.amount;
  const blank = typed.amount === null;
  const what = decision(blank, typed.amount ?? 0, base, held.found);
  const month = kit.month(cell.month);
  if (what === 'nothingToRemove') return { kind: 'done', changed: false, note: kit.say('GRP_NONE_TO_REMOVE', { month }) };
  if (what === 'notNeeded') return { kind: 'done', changed: false };
  const removing = what === 'remove';
  const amount = removing ? 0 : (typed.amount ?? 0) - base;
  if (!removing && held.found && amount === held.amount) return { kind: 'done', changed: false };
  // (9) the calendar of the actuals: a month to come takes nothing new; a closed month asks for a reason, kept in the journal.
  let closed = false;
  if (node.nature === 'actual') {
    const period = periodContext(services, a.ctx);
    const future = futureRefusal(kit.scenario('actual'), true, cell.month, removing, period);
    if (future) return no(refusalText(services.i18n, future));
    closed = needsReason(true, cell.month, held.found ? held.amount : null, removing ? null : amount, period);
    if (closed && (!a.ctx.options.corrections || !a.ctx.reader.entityDef(a.ctx.options.corrections.entity))) return no(kit.say('GRP_NO_JOURNAL'));
  }
  return { a, month: cell.month, line, type: settled.type, category, kept: settled.kept, blank, typed: typed.amount ?? 0, base, existing: held.amount, found: held.found, ids: held.ids, removing, amount, closed };
}

const isDecided = (value: Decided | AdjustOutcome<SubtotalWindow>): value is Decided => 'a' in value;

/** F-BUD-29, R-BUD-54..59: what a value typed into a row of the adjustments asks: a refusal, a note, or the window with its notes. */
export function subtotalQuestion(services: BudgetServices, cell: SubtotalCell): AdjustOutcome<SubtotalWindow | TotalWindow> {
  const a = adjustContext(services);
  if (!a) return no(services.i18n.t('adjust.GRP_LOCKED'));
  const kit = textKit(services, a, cell.project);
  const route = cellRoute(a, cell.node);
  if (route === 'totalGroup') return no(kit.say('GRP_TOTAL_GROUP'));
  if (route === 'groupedRefused') return no(kit.say('GRP_GROUPED_REFUSED'));
  if (route === 'line') return no(kit.say('GRP_LINE'));
  if (route === 'tierOne') {
    if (cell.node.role === 'grouped' && (cell.filtered || isConverted(services, cell.project))) return no(kit.say('GRP_LOCKED'));
    if (cell.node.role === 'grouped' && cell.totalShown === false) return no(kit.say('GRP_TOTAL_HIDDEN'));
    return totalQuestion(services, cell.node.role === 'grouped' ? tierOne(cell) : { project: cell.project, month: cell.month, filter: cell.filter, open: !cell.filtered, typed: cell.typed });
  }
  const d = decide(services, cell);
  if (!isDecided(d)) return d;
  const words = vocabulary(services, a);
  const month = kit.month(d.month);
  const notes = [kit.say('GRP_TYPED_INTO', { node: nodeText(kit, cell.node, cell.path, words.allLines!), scenario: kit.scenario(cell.node.nature), month })];
  const unknown = unknownText(kit, a.rules, d.line, d.type);
  if (unknown !== '') notes.push(unknown);
  if (d.kept) notes.push(kit.say('GRP_KEPT_TYPE', { type: d.type }));
  notes.push(kit.say('GRP_LINES_ADD_UP', { base: kit.money(d.base) }));
  if (!d.blank) notes.push(kit.say('GRP_NEW_TOTAL', { typed: kit.money(d.typed) }));
  notes.push(figureText(kit, d.removing, d.amount, d.found, d.existing), kit.say('GRP_RECORDED_UNDER', { place: placeText(kit, a.rules, d.line, d.type, d.category) }));
  if (d.closed) {
    const period = periodContext(services, a.ctx);
    notes.push(kit.say('GRP_CLOSED', { month, closed: services.i18n.t('adjust.closedPart', { month: kit.month(closedThrough(period.stored, period.current, period.rules)) }) }));
  }
  return {
    kind: 'ask',
    window: { title: kit.say('GRP_TITLE', { month }), notes, removing: d.removing, asksReason: !d.removing || d.closed, reasonLabel: kit.say('ADJ_REASON'), okCaption: kit.say(d.removing ? 'ADJ_REMOVE' : 'ADJ_SAVE') },
  };
}

/** Bud_Adjustments.StageGroupAdjustment: the row of the adjustment of a node, rewritten in place; `amount` null removes it (and its twins). */
export function writeGroupRow(services: BudgetServices, w: Writer, a: AdjustContext, projectId: string, node: { nature: AdjNode['nature']; line: string; type: string; category: string }, month: MonthKey, amount: Cents | null, target: Cents | null, reason: string, ids: readonly string[]): void {
  const { ctx, options, rules } = a;
  const { entity, fields, sourceList, dimensions } = ctx.options.ledger;
  const kit = textKit(services, a, projectId);
  const problem = writeProblem(rules, node.nature, node.type, node.category, month, reason, amount === null);
  if (problem) w.refuse(problem, kit.say(problem as AdjustCode, { category: node.category }));
  if (amount === null) { ids.forEach((id) => w.remove(entity, id)); return; }
  const total = isTotalLine(node.line);
  const lineDimension = dimensions.find((dimension) => dimension.key === a.keys.line);
  if (!total && node.line !== '' && lineDimension) {
    const lineEntity = dimensionEntity(ctx, lineDimension);
    if (lineEntity && !w.table(lineEntity).get(node.line)) w.refuse('GRP_LINE_MISSING', kit.say('GRP_LINE_MISSING', { line: node.line, project: projectId }));
  }
  const values: Record<string, unknown> = {
    [fields.project]: projectId, [fields.scenario]: node.nature === 'actual' ? a.scenario.actual : a.scenario.computed, [fields.month]: month, [fields.amount]: amount, [fields.target!]: target,
    [fields.sourceReference!]: scopeOfLine(rules, node.line), [fields.comments!]: clean(reason), [fields.source!]: ctx.lists.withRole(sourceList!, options.sourceRole)[0]?.value ?? '',
  };
  for (const dimension of dimensions) {
    values[dimension.field] = dimension.key === a.keys.type ? storedType(rules, node.type) : dimension.key === a.keys.category ? (clean(node.category) === '' ? rules.adjustment : node.category)
      : dimension.key === a.keys.line && !total ? node.line : '';
  }
  if (options.fields?.updatedBy) values[options.fields.updatedBy] = services.user();
  if (options.fields?.updatedOn) values[options.fields.updatedOn] = services.clock();
  if (ids[0]) w.update(entity, ids[0], values); else w.insert(entity, values);
  ids.slice(1).forEach((id) => w.remove(entity, id));
}

/** F-BUD-29, R-BUD-58: the window confirmed: the adjustment (and the journal of a closed month) written as one gesture. */
export function saveSubtotal(services: BudgetServices, cell: SubtotalCell, answer: { type?: string; reason?: string }): AdjustOutcome<never> {
  const a = adjustContext(services);
  if (!a) return no(services.i18n.t('adjust.GRP_LOCKED'));
  const kit = textKit(services, a, cell.project);
  const route = cellRoute(a, cell.node);
  if (route === 'tierOne') return saveTotal(services, cell.node.role === 'grouped' ? tierOne(cell) : { project: cell.project, month: cell.month, filter: cell.filter, open: !cell.filtered, typed: cell.typed }, answer);
  if (route !== 'subtotal') return subtotalQuestion(services, cell) as AdjustOutcome<never>;
  const d = decide(services, cell);
  if (!isDecided(d)) return d as AdjustOutcome<never>;
  const reason = clean(answer.reason);
  if ((!d.removing || d.closed) && reason === '') return no(kit.say('ADJ_REASON_REQUIRED'));
  const node = { nature: cell.node.nature, line: d.line, type: d.type, category: d.category };
  const month = kit.month(d.month);
  const result = services.store.tryTx({ label: services.i18n.t(d.removing ? 'adjust.gesture.remove' : 'adjust.gesture.subtotal', { month }), command: ADJUST_COMMAND }, (w) => {
    const live = adjustContext(services, w) ?? a;
    writeGroupRow(services, w, live, cell.project, node, d.month, d.removing ? null : d.amount, d.removing ? null : d.typed, reason, d.ids);
    if (d.closed) {
      // R-BUD-58: its own line of the journal: the reserved key in the place of the item, never the line of the amounts of its category.
      const dims: Record<string, string> = {};
      for (const dimension of live.ctx.options.ledger.dimensions) {
        dims[dimension.key] = dimension.key === a.keys.type ? d.type : dimension.key === a.keys.category ? d.category : dimension.key === a.keys.line ? journalLineOf(d.line)
          : dimension.key === a.keys.item ? journalKeyOf(a.rules, d.line) : '';
      }
      writeCorrection(services, live.ctx, w, { project: cell.project, entry: { scenario: a.scenario.actual, dims }, month: d.month, old: d.found ? d.existing : null, next: d.removing ? null : d.amount, reason });
    }
  });
  return result.ok ? { kind: 'done', changed: true } : no(result.refusal.message);
}

/** F-BUD-30: a double click on an Adjustment line: its facts (one per adjustment the cell holds), or how the line works. */
export function lineFacts(services: BudgetServices, projectId: string, node: AdjNode, month: MonthKey | null, filter: string): { title: string; text: string; ids: string[] } {
  const a = adjustContext(services);
  if (!a) return { title: '', text: '', ids: [] };
  const kit = textKit(services, a, projectId);
  const title = services.i18n.t('adjust.facts.title');
  if (month === null) return { title, text: kit.say('GRP_LINE'), ids: [] };
  const wanted = filterOf(a, filter);
  const rows = readProject(services, a, projectId).rows.filter((row) => row.kind === 'group' && row.month === month && row.nature === node.nature && same(rowLine(a, row), node.line)
    && (clean(node.type) === '' || same(row.dims[a.keys.type] ?? '', node.type)) && (wanted === a.rules.scopes.all || same(row.dims[a.keys.type] ?? '', wanted))
    && same(isAdjustmentCategory(a.rules, row.dims[a.keys.category]) ? '' : row.dims[a.keys.category] ?? '', isAdjustmentCategory(a.rules, node.category) ? '' : node.category));
  if (rows.length === 0) return { title, text: kit.say('GRP_NONE_TO_REMOVE', { month: kit.month(month) }), ids: [] };
  const text = rows.map((row) => factsText(kit, a.rules, {
    nature: row.nature, line: rowLine(a, row), type: row.dims[a.keys.type] ?? '', category: row.dims[a.keys.category] ?? '', month, amount: row.amount, target: row.target, reason: row.reason,
    author: row.by, stamp: row.on === '' ? '' : row.on.slice(0, 16).replace('T', ' '),
  })).join('\n\n');
  return { title, text, ids: rows.map((row) => row.id) };
}

/** What a row of the adjustments answers when no value is typed (a hint under the cell, a click on a subtotal). */
export function rowHint(services: BudgetServices, projectId: string, node: AdjNode): string {
  const a = adjustContext(services);
  if (!a) return '';
  const kit = textKit(services, a, projectId);
  const route = cellRoute(a, node);
  if (route === 'totalGroup') return kit.say('GRP_TOTAL_GROUP');
  if (route === 'groupedRefused') return kit.say('GRP_GROUPED_REFUSED');
  if (route === 'line') return kit.say('GRP_LINE');
  if (route === 'tierOne') return kit.say('ADJ_NOTICE_HINT');
  return route === 'subtotal' && isTypedRollup(node) ? kit.say('GRP_SUBTOTAL') : route === 'subtotal' ? kit.say('GRP_LIST_HINT') : '';
}
