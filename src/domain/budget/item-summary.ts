// What the form of a work item says of its budget (F-SCH-15, R-SCH-99; port
// of Sch_ActivityBudget.GapTexts and ShowTypedSummary): the gap between the
// cost counted and the estimate, and the two parts the budget counts - on
// months, not dated - as texts. Pure: the amounts come in cents.
import type { Cents } from '../util/money';
import { costGap } from './forecast';
import { amountWithCode } from './manual';

export interface SummaryWords {
  /** Shown without an amount: "--". */
  none: string;
  /** Shown for a negative cost, which the budget counts 0: "negative, counted 0". */
  negative: string;
  /** Shown when a currency has no rate: "no rate ({codes})". */
  noRate: string;
}

export const SUMMARY_WORDS: SummaryWords = { none: '--', negative: 'negative, counted 0', noRate: 'no rate ({codes})' };

/**
 * R-SCH-99: Gap to Estimate = the Forecasted Cost minus the Estimated Cost: "+200.00 CAD", "-300.00 CAD",
 * "0.00 CAD"; "--" without an estimate or when the cost is no number; a negative cost reads "negative, counted 0".
 * `cost` undefined: what was typed is no number.
 */
export function gapText(cost: Cents | null | undefined, estimate: Cents | null | undefined, code: string, words: SummaryWords = SUMMARY_WORDS): string {
  if (cost === undefined) return words.none;
  if (cost !== null && cost < 0) return words.negative;
  const gap = costGap(cost, estimate);
  if (gap === null) return words.none;
  return `${gap > 0 ? '+' : ''}${amountWithCode(gap, code)}`;
}

/** "no rate (CAD)": the codes that have no rate, in place of an amount that cannot be converted. */
export const noRateText = (codes: readonly string[], words: SummaryWords = SUMMARY_WORDS): string => words.noRate.replace('{codes}', codes.join(', '));
