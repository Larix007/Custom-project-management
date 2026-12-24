// Purchase orders (Tracker Dom_BudgetTree: PoProblem, PoLineProblem,
// PoAmountProblem, UnderPoQuestion; R-BUD-85..90): an order carries lines, one
// per line of the hierarchy it covers; its amount is the sum of its lines.
import type { Refusal } from '../model/records';
import { formatCents, type Cents } from '../util/money';
import { clean } from '../util/text';
import { budgetRefusal } from './messages';

export interface OrderInput {
  number: unknown;
  project: unknown;
  supplier?: unknown;
  amount: Cents | null;
  /** False when the pack has no supplier on an order. */
  supplierRequired?: boolean;
}

/** The header of an order: its number, its project, its supplier, an amount not below zero. */
export function orderProblem(order: OrderInput): Refusal | null {
  if (clean(order.number) === '') return budgetRefusal('BUD_PO_NUMBER_REQUIRED');
  if (clean(order.project) === '') return budgetRefusal('BUD_PO_PROJECT_REQUIRED');
  if (order.supplierRequired !== false && clean(order.supplier) === '') return budgetRefusal('BUD_PO_SUPPLIER_REQUIRED');
  if (order.amount !== null && order.amount < 0) return budgetRefusal('BUD_PO_NEGATIVE');
  return null;
}

export interface OrderLineInput {
  line: string;
  label: string;
  amount: Cents | null;
}

/** A line of an order: the line of the hierarchy it covers, once per order, an amount not below zero. */
export function orderLineProblem(line: OrderLineInput, others: readonly string[], lineLabel: string): Refusal | null {
  if (clean(line.line) === '') return budgetRefusal('BUD_PO_LINE_REQUIRED', { line: lineLabel });
  if (line.amount !== null && line.amount < 0) return budgetRefusal('BUD_PO_LINE_NEGATIVE', { label: line.label });
  if (others.includes(line.line)) return budgetRefusal('BUD_PO_LINE_TWICE', { label: line.label, line: lineLabel });
  return null;
}

/** The amount of an order is the sum of its lines; null when it has none (the amount typed stands). */
export const linesTotal = (amounts: readonly (Cents | null | undefined)[]): Cents | null =>
  (amounts.length === 0 ? null : amounts.reduce<Cents>((total, amount) => total + (amount ?? 0), 0));

export interface OrderGap {
  number: string;
  amount: Cents;
  lines: number;
  total: Cents;
}

/** An order whose amount no longer is the sum of its lines (the consistency check proposes the sum). */
export function orderGap(number: string, amount: Cents | null, lineAmounts: readonly (Cents | null | undefined)[]): OrderGap | null {
  const total = linesTotal(lineAmounts);
  if (total === null || total === (amount ?? 0)) return null;
  return { number, amount: amount ?? 0, lines: lineAmounts.length, total };
}

const money = (cents: Cents): string => formatCents(cents, { group: ',' });

/** "12,000.00 USD + 500.00 CAD": amounts by currency, in the order met. */
export function amountsByCurrencyText(amounts: readonly { currency: string; amount: Cents }[]): string {
  const totals = new Map<string, Cents>();
  for (const item of amounts) totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount);
  return [...totals].map(([currency, amount]) => `${money(amount)} ${currency}`.trim()).join(' + ');
}

export const orderGapText = (gap: OrderGap): string =>
  `Purchase order ${gap.number}: its amount (${money(gap.amount)}) differs from the sum of its ${gap.lines} line(s) (${money(gap.total)}).`;
