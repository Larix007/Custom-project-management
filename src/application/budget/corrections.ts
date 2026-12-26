// The journal of the corrections of a closed month (R-BUD-25, R-BUD-26,
// R-DAT-82): one line per amount changed, written in the transaction of the
// amount, with the reason, who and when; never changed afterwards.
import { amountText, type TypedAmount } from '../../domain/budget/actuals';
import { lineKeyOf, type LedgerEntry } from '../../domain/budget/entries';
import { budgetRefusal } from '../../domain/budget/messages';
import { monthLabel } from '../../domain/budget/periods';
import type { Rec, Refusal } from '../../domain/model/records';
import type { MonthKey } from '../../domain/util/dates';
import { clean, textOf } from '../../domain/util/text';
import { lineLabel } from '../../domain/work/model';
import type { Writer } from '../ports/store';
import type { BudgetContext, BudgetServices } from './context';
import { dimensionLabel, monthOf } from './ledger';

export interface CorrectionInput {
  project: string;
  entry: Pick<LedgerEntry, 'scenario' | 'dims'>;
  month: MonthKey;
  old: TypedAmount;
  next: TypedAmount;
  reason: string;
}

/** The value the journal keeps for a dimension: the list value, or the name of the line or item as it reads today. */
function journalValue(ctx: BudgetContext, key: string, value: string): string {
  const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === key);
  return dimension && dimension.kind !== 'value' ? dimensionLabel(ctx, dimension, value) : value;
}

/** R-BUD-25: the journal exists, and the reason is given. */
export function correctionProblem(ctx: BudgetContext, reason: string | undefined, months: readonly MonthKey[], names?: readonly string[]): Refusal | null {
  if (!ctx.options.corrections || !ctx.reader.entityDef(ctx.options.corrections.entity)) return budgetRefusal('BUD_NO_JOURNAL');
  if (clean(reason) === '') return budgetRefusal('BUD_REASON_REQUIRED', { months: months.map((month) => monthLabel(month, names)).join(', ') });
  return null;
}

/** One line of the journal, in the transaction of the amount it explains. */
export function writeCorrection(services: BudgetServices, ctx: BudgetContext, w: Writer, input: CorrectionInput): void {
  const journal = ctx.options.corrections!;
  const values: Record<string, unknown> = {
    [journal.fields.project]: input.project,
    [journal.fields.scenario]: input.entry.scenario,
    [journal.fields.month]: input.month,
    [journal.fields.oldAmount]: input.old,
    [journal.fields.newAmount]: input.next,
    [journal.fields.reason]: clean(input.reason),
    [journal.fields.by]: services.user(),
    [journal.fields.on]: services.clock(),
    [journal.fields.gesture]: w.gesture.id ?? '',
  };
  for (const [key, field] of Object.entries(journal.fields.dimensions)) values[field] = journalValue(ctx, key, input.entry.dims[key] ?? '');
  w.insert(journal.entity, values);
}

export interface CorrectionLine {
  on: string;
  by: string;
  month: MonthKey | null;
  old: TypedAmount;
  next: TypedAmount;
  reason: string;
  line: string;
  rec: Rec;
}

const amountOf = (value: unknown): TypedAmount => (typeof value === 'number' ? value : null);

function lineOfRec(ctx: BudgetContext, rec: Rec): CorrectionLine {
  const { fields } = ctx.options.corrections!;
  const names = ctx.options.ledger.dimensions.map((dimension) => textOf(rec[fields.dimensions[dimension.key] ?? ''])).filter((part) => part !== '');
  return {
    on: textOf(rec[fields.on]), by: textOf(rec[fields.by]) || '(unknown)', month: monthOf(rec[fields.month]), old: amountOf(rec[fields.oldAmount]),
    next: amountOf(rec[fields.newAmount]), reason: textOf(rec[fields.reason]), line: names.join(' | '), rec,
  };
}

/** R-BUD-26: the corrections of a project, the most recent first; of one line and month when given. */
export function corrections(ctx: BudgetContext, projectId: string, cell?: { entry: Pick<LedgerEntry, 'scenario' | 'dims'>; month: MonthKey }): CorrectionLine[] {
  const journal = ctx.options.corrections;
  if (!journal || !ctx.reader.entityDef(journal.entity)) return [];
  let recs = ctx.reader.table(journal.entity).find(journal.fields.project, projectId);
  if (cell) {
    const wanted: Record<string, string> = {};
    for (const key of Object.keys(journal.fields.dimensions)) wanted[key] = journalValue(ctx, key, cell.entry.dims[key] ?? '');
    const key = lineKeyOf(ctx.options, wanted);
    recs = recs.filter((rec) => {
      const held: Record<string, string> = {};
      for (const [dimension, field] of Object.entries(journal.fields.dimensions)) held[dimension] = textOf(rec[field]);
      return rec[journal.fields.month] === cell.month && lineKeyOf(ctx.options, held) === key
        && clean(textOf(rec[journal.fields.scenario])).toUpperCase() === clean(cell.entry.scenario).toUpperCase();
    });
  }
  return recs.map((rec) => lineOfRec(ctx, rec)).sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
}

const stampOf = (line: CorrectionLine): string => (line.on.length >= 16 ? `${line.on.slice(0, 10)} ${line.on.slice(11, 16)}` : '(no date)');

/** "2026-12-03 14:05  Ana  90.00 -> 95.00  (reason)". */
export function correctionText(line: CorrectionLine): string {
  return `${stampOf(line)}  ${line.by}  ${amountText(line.old)} -> ${amountText(line.next)}  (${line.reason})`;
}

/** F-BUD-21 (Dom_ActualCorrection.ProjectListText): a correction in the journal of its project: when, who, the month and the line, then the amounts and the reason. */
export function projectCorrectionText(line: CorrectionLine, names?: readonly string[]): string {
  return `${stampOf(line)}  ${line.by}  ${monthLabel(line.month, names)}  ${line.line}\n    ${amountText(line.old)} -> ${amountText(line.next)}  (${line.reason})`;
}

/** F-BUD-21: what the window of the journal of a project shows: its heading, then every correction, a blank line between two. */
export function projectJournal(services: BudgetServices, ctx: BudgetContext, projectId: string, names?: readonly string[]): { title: string; text: string } {
  const lines = corrections(ctx, projectId);
  const root = ctx.work?.levels[0];
  const heading = services.i18n.t('budget.corrections.heading', { project: root && ctx.work ? lineLabel(ctx.work, { level: root, id: projectId }) : projectId, count: lines.length });
  const body = lines.length === 0 ? services.i18n.t('budget.corrections.noneProject') : lines.map((line) => projectCorrectionText(line, names)).join('\n\n');
  return { title: services.i18n.t('budget.corrections.project'), text: `${heading}\n\n${body}` };
}
