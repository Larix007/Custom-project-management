// Committed against invoiced (R-VAR-16, R-VAR-21..25): what each purchase
// order of the project commits, what the actuals that cite its number have
// invoiced, order line by order line, and where each one stands. Nothing is
// converted: an order in another currency than the budget is shown and left
// out of the totals.
import type { Cents } from '../util/money';
import type { VarEntry } from './entries';

export interface OrderLineInput {
  /** The line of the hierarchy the order line covers. */
  line: string;
  amount: Cents;
}

export interface OrderInput {
  id: string;
  /** As written; compared through `key`. */
  number: string;
  /** The number in its comparison form (case and spaces ignored). */
  key: string;
  supplier: string;
  currency: string;
  open: boolean;
  amount: Cents;
  lines: readonly OrderLineInput[];
}

export type OrderStatus = 'otherCurrency' | 'notOnLine' | 'overInvoiced' | 'nothingInvoiced' | 'settled' | 'closedLeft' | 'inProgress';

export interface Commitment {
  /** The order, for a drill-through. */
  orderId: string;
  number: string;
  supplier: string;
  currency: string;
  /** Same currency as the budget: only then are amounts compared and added up. */
  comparable: boolean;
  open: boolean;
  /** null on the "outside its lines" row. */
  committed: Cents | null;
  invoiced: Cents;
  /** The line of the hierarchy of an order-line row; '' on the order itself. */
  line: string;
  outside: boolean;
  /** null when the lines of the hierarchy are not known: one honest row per order. */
  children: Commitment[] | null;
}

export interface Commitments {
  rows: Commitment[];
  /** R-VAR-23: the actuals that cite no order. */
  withoutOrder: Cents;
  /** R-VAR-23: the actuals that cite a number no order of the project carries. */
  unknownOrder: Cents;
}

const add = (map: Map<string, Cents>, key: string, amount: Cents): void => { map.set(key, (map.get(key) ?? 0) + amount); };

/** R-VAR-21, R-VAR-22: the orders with what was invoiced on each and on each of their lines. */
export function buildCommitments(entries: readonly VarEntry[], orders: readonly OrderInput[] | null, budgetCurrency: string, withLines: boolean): Commitments {
  const result: Commitments = { rows: [], withoutOrder: 0, unknownOrder: 0 };
  const byOrder = new Map<string, Cents>();
  const byLine = new Map<string, Cents>();
  for (const entry of entries) {
    if (entry.slot !== 'actual') continue;
    if (entry.order === '') { result.withoutOrder += entry.amount; continue; }
    add(byOrder, entry.order, entry.amount);
    add(byLine, `${entry.order}\u001f${entry.line}`, entry.amount);
  }
  if (!orders) return result;
  const seen = new Set<string>();
  const same = (currency: string): boolean => currency.trim().toUpperCase() === budgetCurrency.trim().toUpperCase();
  for (const order of orders) {
    seen.add(order.key);
    const base = { orderId: order.id, number: order.number, supplier: order.supplier, currency: order.currency, comparable: same(order.currency), open: order.open };
    const row: Commitment = { ...base, committed: order.amount, invoiced: byOrder.get(order.key) ?? 0, line: '', outside: false, children: null };
    if (withLines) {
      const children: Commitment[] = [];
      let allocated = 0;
      for (const line of order.lines) {
        const invoiced = byLine.get(`${order.key}\u001f${line.line}`) ?? 0;
        allocated += invoiced;
        children.push({ ...base, committed: line.amount, invoiced, line: line.line, outside: false, children: null });
      }
      // R-VAR-22: what was invoiced on the order outside the lines it covers.
      if (order.lines.length > 0 && row.invoiced !== allocated) {
        children.push({ ...base, committed: null, invoiced: row.invoiced - allocated, line: '', outside: true, children: null });
      }
      row.children = children;
    }
    result.rows.push(row);
  }
  for (const [key, amount] of byOrder) if (!seen.has(key)) result.unknownOrder += amount;
  return result;
}

/** R-VAR-21: left to invoice = committed - invoiced. */
export const remaining = (row: Commitment): Cents => (row.committed ?? 0) - row.invoiced;
export const isOverInvoiced = (row: Commitment): boolean => row.invoiced > (row.committed ?? 0);

/** R-VAR-24: the first case that holds, in this order. */
export function orderStatus(row: Commitment): OrderStatus {
  if (!row.comparable) return 'otherCurrency';
  if (row.outside) return 'notOnLine';
  if (isOverInvoiced(row)) return 'overInvoiced';
  if (row.invoiced === 0) return 'nothingInvoiced';
  if (remaining(row) === 0) return 'settled';
  return row.open ? 'inProgress' : 'closedLeft';
}

/** R-VAR-25: the totals keep the comparable orders only; their lines are not added again. */
export function orderTotals(rows: readonly Commitment[]): { committed: Cents; invoiced: Cents } {
  const totals = { committed: 0, invoiced: 0 };
  for (const row of rows) {
    if (!row.comparable) continue;
    totals.committed += row.committed ?? 0;
    totals.invoiced += row.invoiced;
  }
  return totals;
}

export interface OpenCommitments {
  total: Cents;
  /** R-VAR-17: the open orders in another currency, left out: "PO-7 (EUR)". */
  excluded: string[];
}

/** R-VAR-17: what is left to invoice on the open orders in the currency of the budget; an over-invoiced order counts 0. */
export function openCommitments(rows: readonly Commitment[], unnamed: string): OpenCommitments {
  const result: OpenCommitments = { total: 0, excluded: [] };
  for (const row of rows) {
    if (!row.open) continue;
    if (row.comparable) result.total += Math.max(0, remaining(row));
    else result.excluded.push(`${row.number.trim() === '' ? unnamed : row.number.trim()} (${row.currency})`);
  }
  return result;
}
