// The values the items of a batch share, as far as the matrix adds to those
// of the work engine (R-SCH-126, R-SMX-94): one amount (a field of the item,
// named by the pack) typed once for every new item - never when the lines
// chosen are in several currencies, each currency being the one of the root
// record of the line (the Tracker: the Budget Currency of the project).
import { effective } from '../../domain/data/effective';
import { matrixRefusal } from '../../domain/matrix/messages';
import type { Refusal } from '../../domain/model/records';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { lineLabel, lineOwnLabel, rootIdOf } from '../../domain/work/model';
import { commonDatesProblem, type BatchCommon, type CommonDate } from '../work/batch';
import type { MatrixContext } from './context';
import { ownerRecord } from './derivations';
import { matrixRows } from './model';

export interface BatchAmount {
  /** The field of the item that takes the amount. */
  field: string;
  /** How the wizard names it. */
  caption: string;
  /** The currencies of the lines chosen, each once, in the order met; empty when the pack says no currency. */
  codes: string[];
}

/** The amount the batch offers for these lines; undefined when the pack names none. */
export function batchAmount(ctx: MatrixContext, rowIds: readonly string[]): BatchAmount | undefined {
  const amount = ctx.options.batch?.amount;
  const { work, level } = ctx;
  const def = work.reader.entityDef(work.options.item.entity);
  const field = def?.fields.find((candidate) => candidate.key === amount?.field);
  if (!amount || !field) return undefined;
  const root = work.levels[0];
  const codes: string[] = [];
  if (root && amount.currencyField) {
    for (const rowId of rowIds) {
      const line = work.reader.table(level.entity).get(rowId);
      const top = line ? work.reader.table(root.entity).get(ctx.root ? line.id : rootIdOf(work, line)) : undefined;
      const code = top ? clean(effective(work.reader, work.settings, root.entity, top, amount.currencyField)).toUpperCase() : '';
      if (code !== '' && !codes.includes(code)) codes.push(code);
    }
  }
  return { field: field.key, caption: amount.caption ?? field.label, codes };
}

/** R-SMX-94 (Dom_Batch.SeveralCurrencies): one amount cannot be in all of them. */
export const severalCurrencies = (amount: Pick<BatchAmount, 'codes'> | undefined): boolean => (amount?.codes.length ?? 0) > 1;

/** R-SMX-94 (Dom_Batch.CostCaption): "Forecasted Cost (CAD)" when the lines are in one currency. */
export const amountCaption = (amount: BatchAmount): string => (amount.codes.length === 1 ? `${amount.caption} (${amount.codes[0]})` : amount.caption);

export type CommonKey = CommonDate | 'amount';

/**
 * R-SCH-126 (Sch_Batch.DefaultsProblem): in order, the first value of step 2 that cannot make a draft,
 * shown on its field: the dates (work engine), then the amount - a number, never negative, and none at
 * all when the lines are in several currencies.
 */
export function commonProblem(ctx: MatrixContext, common: Pick<BatchCommon, CommonDate>, typedAmount: unknown, rowIds: readonly string[]): { key: CommonKey; refusal: Refusal } | null {
  const dates = commonDatesProblem(ctx.services, common);
  if (dates) return dates;
  const amount = batchAmount(ctx, rowIds);
  if (!amount || isBlank(typedAmount)) return null;
  const params = { field: amount.caption, codes: amount.codes.join(', '), variant: amount.field };
  const value = parseNumber(typedAmount);
  const code = value === null ? 'MX_BATCH_NOT_NUMBER' : value < 0 ? 'MX_BATCH_NEGATIVE' : severalCurrencies(amount) ? 'MX_BATCH_CURRENCIES' : null;
  return code ? { key: 'amount', refusal: matrixRefusal(code, params, { field: amount.field }) } : null;
}

/** F-SCH-35: a line the batch offers at step 1. */
export interface BatchLine {
  id: string;
  /** "P-100 / 0332417130". */
  label: string;
  /** The root record of the line (its project) and its name: the filter of step 1. */
  rootId: string;
  rootLabel: string;
  /** What Search reads: the texts of the line and of the records its columns are read on (the part, its description...). */
  text: string;
}

/**
 * F-SCH-35 (Sch_BatchLists.TargetRows): EVERY living line of the sheet, whatever the project the view shows -
 * the batch may add to the lines of several projects; a deleted line, or one of a deleted project, is not offered.
 */
export function batchLines(ctx: MatrixContext): BatchLine[] {
  const { work, level, sheet } = ctx;
  const root = work.levels[0];
  const texts = (entity: string, rec: Record<string, unknown> | undefined): string[] => {
    const def = rec ? work.reader.entityDef(entity) : undefined;
    return def ? def.fields.filter((field) => field.kind === 'text' || field.kind === 'code').map((field) => clean(rec![field.key])).filter((text) => text !== '') : [];
  };
  return matrixRows(ctx, { scope: 'all' }).map((row) => {
    const label = lineLabel(work, { level, id: row.id });
    const owners = Object.keys(sheet.owners).flatMap((entity) => texts(entity, ownerRecord(ctx, entity, row)));
    return {
      id: row.id, label, rootId: row.rootId,
      rootLabel: root && !ctx.root ? lineOwnLabel(work, { level: root, id: row.rootId }) : '',
      text: [label, ...owners].join(' ').toLowerCase(),
    };
  });
}

/** F-SCH-35 (Frm_BatchWizard: the Project filter and Search of step 1): the lines of one root ('' = all) whose texts hold every word typed. */
export function filterBatchLines(lines: readonly BatchLine[], rootId: string, search: string): BatchLine[] {
  const words = search.toLowerCase().split(/\s+/).filter((word) => word !== '');
  return lines.filter((line) => (rootId === '' || line.rootId === rootId) && words.every((word) => line.text.includes(word)));
}
