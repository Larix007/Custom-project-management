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
import { rootIdOf } from '../../domain/work/model';
import { commonDatesProblem, type BatchCommon, type CommonDate } from '../work/batch';
import type { MatrixContext } from './context';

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
