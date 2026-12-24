// Purchase orders (R-BUD-85..91): the rules of an order and of its lines as
// store rules (the same for the form, the grid, a paste and an import), the
// amount derived from the lines, the orders that cover a line of the
// hierarchy, the report of what cites an order, the consistency check.
import { budgetRefusal } from '../../domain/budget/messages';
import { amountsByCurrencyText, linesTotal, orderGap, orderLineProblem, orderProblem, type OrderGap } from '../../domain/budget/orders';
import type { OrderOptions } from '../../domain/budget/options';
import { effective } from '../../domain/data/effective';
import type { Reader } from '../../domain/model/reading';
import type { Rec, Result } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import type { Cents } from '../../domain/util/money';
import { clean, normalizeCode, textOf } from '../../domain/util/text';
import { lineLabel, lineOf } from '../../domain/work/model';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { projectCurrency } from './forecast';
import { dimensionEntity } from './ledger';

const cents = (value: unknown): Cents | null => (typeof value === 'number' ? value : null);
/** What names a line among those of its project ("P-100 / 0332417130" reads "0332417130"). */
const ownLabel = (label: string): string => label.split(' / ').pop() ?? label;

export const linesOfOrder = (reader: Reader, orders: OrderOptions, orderId: string): Rec[] => reader.table(orders.lines.entity).find(orders.lines.fields.order, orderId);

export function isOrderClosed(ctx: BudgetContext, order: Rec): boolean {
  const orders = ctx.options.orders!;
  return ctx.lists.hasRole(orders.statusList, effective(ctx.reader, ctx.settings, orders.entity, order, orders.fields.status), orders.closedRole);
}

/** The line of the hierarchy a ledger line or item belongs to (the line the orders cover). */
export function coveredLine(ctx: BudgetContext, dims: Record<string, string>): string {
  for (const dimension of ctx.options.ledger.dimensions) {
    const id = dims[dimension.key];
    if (!id) continue;
    if (dimension.kind === 'line') return id;
    if (dimension.kind === 'item' && ctx.work) {
      const entity = dimensionEntity(ctx, dimension);
      const item = entity ? ctx.reader.table(entity).get(id) : undefined;
      const line = item ? lineOf(ctx.work, item) : undefined;
      const lineEntity = ctx.reader.entityDef(ctx.options.orders?.lines.entity ?? '')?.fields.find((field) => field.key === ctx.options.orders?.lines.fields.line)?.ref;
      if (line && line.level.entity === lineEntity) return line.id;
    }
  }
  return '';
}

export interface Coverage {
  count: number;
  /** "12,000.00 USD + 500.00 CAD": what the open orders hold on the line, by currency of order. */
  amounts: string;
  label: string;
}

/** R-BUD-90: the open orders that hold a line on this line of the hierarchy. */
export function ordersCovering(ctx: BudgetContext, lineId: string): Coverage | null {
  const orders = ctx.options.orders;
  if (!orders || lineId === '' || !ctx.reader.entityDef(orders.entity)) return null;
  const amounts: { currency: string; amount: Cents }[] = [];
  for (const line of ctx.reader.table(orders.lines.entity).find(orders.lines.fields.line, lineId)) {
    const order = ctx.reader.table(orders.entity).get(textOf(line[orders.lines.fields.order]));
    if (!order || isOrderClosed(ctx, order)) continue;
    const currency = orders.fields.currency ? textOf(effective(ctx.reader, ctx.settings, orders.entity, order, orders.fields.currency)) : '';
    amounts.push({ currency, amount: cents(line[orders.lines.fields.amount]) ?? 0 });
  }
  if (amounts.length === 0) return null;
  const lineEntity = ctx.reader.entityDef(orders.lines.entity)?.fields.find((field) => field.key === orders.lines.fields.line)?.ref;
  const level = ctx.work?.levels.find((candidate) => candidate.entity === lineEntity);
  return { count: amounts.length, amounts: amountsByCurrencyText(amounts), label: level && ctx.work ? ownLabel(lineLabel(ctx.work, { level, id: lineId })) : lineId };
}

/** R-BUD-85..87: the rules of an order and of its lines, plugged into the store. */
export function orderRules(services: BudgetServices): StoreRule[] {
  const orders = (): OrderOptions | undefined => budgetContext(services)?.options.orders;
  const header: StoreRule = {
    name: 'budget.order',
    onWrite(write) {
      const options = orders();
      if (!options || write.entity !== options.entity) return;
      const { fields } = options;
      const lines = write.before ? linesOfOrder(write.reader, options, write.after.id) : [];
      const total = linesTotal(lines.map((line) => cents(line[options.lines.fields.amount])));
      // R-BUD-87: the amount of an order with lines is their sum, never a typed one.
      if (total !== null && write.after[fields.amount] !== total) write.set(fields.amount, total);
      const problem = orderProblem({
        number: write.after[fields.number], project: write.after[fields.project], supplier: fields.supplier ? write.after[fields.supplier] : '',
        amount: cents(write.after[fields.amount]), supplierRequired: !!fields.supplier,
      });
      if (problem) return problem;
      // C-BUD-37: a new order takes the currency of its project when none is given.
      if (!write.before && fields.currency && clean(write.after[fields.currency]) === '') {
        const currency = projectCurrency(budgetContext(services, write.reader)!, textOf(write.after[fields.project]));
        if (currency !== '') write.set(fields.currency, currency);
      }
      const number = normalizeCode(write.after[fields.number]);
      const twin = write.reader.table(options.entity).all().find((other) => other.id !== write.after.id && normalizeCode(other[fields.number]) === number);
      if (twin) return budgetRefusal('BUD_PO_NUMBER_TAKEN', { number: clean(write.after[fields.number]) }, { field: fields.number });
      if (write.before && lines.length > 0 && write.before[fields.project] !== write.after[fields.project]) {
        const ctx = budgetContext(services, write.reader)!;
        const level = ctx.work?.levels.find((candidate) => candidate.entity === write.reader.entityDef(options.lines.entity)?.fields.find((field) => field.key === options.lines.fields.line)?.ref);
        const project = ctx.work?.levels[0];
        const label = project && ctx.work ? lineLabel(ctx.work, { level: project, id: textOf(write.before[fields.project]) }) : textOf(write.before[fields.project]);
        return budgetRefusal('BUD_PO_PROJECT_LOCKED', { project: label, lines: level?.labelPlural ?? level?.label ?? 'lines' }, { field: fields.project });
      }
      return undefined;
    },
  };
  const sync = (reader: Reader, writer: { update(entity: string, id: string, patch: Record<string, unknown>): Rec }, options: OrderOptions, orderId: string, without?: string): void => {
    const order = reader.table(options.entity).get(orderId);
    if (!order) return;
    const lines = linesOfOrder(reader, options, orderId).filter((line) => line.id !== without);
    const total = linesTotal(lines.map((line) => cents(line[options.lines.fields.amount]))) ?? 0;
    if (order[options.fields.amount] !== total) writer.update(options.entity, orderId, { [options.fields.amount]: total });
  };
  const line: StoreRule = {
    name: 'budget.orderLine',
    onWrite(write) {
      const options = orders();
      if (!options || write.entity !== options.lines.entity) return;
      const ctx = budgetContext(services, write.reader)!;
      const { fields } = options.lines;
      const lineEntity = write.def.fields.find((field) => field.key === fields.line)?.ref;
      const level = ctx.work?.levels.find((candidate) => candidate.entity === lineEntity);
      const lineId = textOf(write.after[fields.line]);
      const label = level && ctx.work && lineId !== '' ? ownLabel(lineLabel(ctx.work, { level, id: lineId })) : lineId;
      const others = linesOfOrder(write.reader, options, textOf(write.after[fields.order])).filter((other) => other.id !== write.after.id).map((other) => textOf(other[fields.line]));
      const problem = orderLineProblem({ line: lineId, label, amount: cents(write.after[fields.amount]) }, others, level?.label ?? 'line');
      if (problem) return { ...problem, field: problem.code === 'BUD_PO_LINE_NEGATIVE' ? fields.amount : fields.line };
      // R-BUD-86: an order only covers lines of its own project.
      const order = write.reader.table(options.entity).get(textOf(write.after[fields.order]));
      const covered = lineEntity ? write.reader.table(lineEntity).get(lineId) : undefined;
      if (order && covered && level?.parentField && textOf(covered[level.parentField]) !== textOf(order[options.fields.project])) {
        const project = ctx.work?.levels[0];
        const projectLabel = project && ctx.work ? lineLabel(ctx.work, { level: project, id: textOf(order[options.fields.project]) }) : '';
        return budgetRefusal('BUD_PO_LINE_OTHER_PROJECT', { label, project: projectLabel, lines: level.labelPlural ?? level.label }, { field: fields.line });
      }
      return undefined;
    },
    afterWrite(write) {
      const options = orders();
      if (!options || write.entity !== options.lines.entity) return;
      sync(write.writer, write.writer, options, textOf(write.after[options.lines.fields.order]));
      const before = write.before ? textOf(write.before[options.lines.fields.order]) : '';
      if (before !== '' && before !== textOf(write.after[options.lines.fields.order])) sync(write.writer, write.writer, options, before);
    },
    afterRemove(removed) {
      const options = orders();
      if (!options || removed.entity !== options.lines.entity) return;
      sync(removed.writer, removed.writer, options, textOf(removed.rec[options.lines.fields.order]), removed.rec.id);
    },
  };
  return [header, line];
}

/** R-BUD-88: how many budget entries cite the number of an order (the link is a number in text: none is changed). */
export function entriesCiting(ctx: BudgetContext, number: unknown): number {
  const field = ctx.options.ledger.fields.order;
  const wanted = normalizeCode(number);
  if (!field || wanted === '') return 0;
  return ctx.reader.table(ctx.options.ledger.entity).where((rec) => normalizeCode(rec[field]) === wanted).length;
}

/** R-BUD-87: a closed order goes back to an open status: asked before it counts again. */
export function reopensOrder(ctx: BudgetContext, before: Rec | undefined, statusAfter: unknown): boolean {
  const orders = ctx.options.orders;
  if (!orders || !before) return false;
  return isOrderClosed(ctx, before) && !ctx.lists.hasRole(orders.statusList, statusAfter === '' || statusAfter === null ? undefined : statusAfter, orders.closedRole)
    && ctx.lists.resolve(orders.statusList, statusAfter) !== undefined;
}

export interface OrderCheck {
  gaps: (OrderGap & { id: string })[];
  /** Lines whose line of the hierarchy is gone, or belongs to another project. */
  orphans: { id: string; order: string }[];
}

/** R-BUD-89: the orders whose amount is not the sum of their lines, and the orphan lines. */
export function checkOrders(ctx: BudgetContext): OrderCheck {
  const orders = ctx.options.orders;
  const check: OrderCheck = { gaps: [], orphans: [] };
  if (!orders || !ctx.reader.entityDef(orders.entity)) return check;
  const lineEntity = ctx.reader.entityDef(orders.lines.entity)?.fields.find((field) => field.key === orders.lines.fields.line)?.ref;
  const level = ctx.work?.levels.find((candidate) => candidate.entity === lineEntity);
  for (const order of ctx.reader.table(orders.entity).all()) {
    const lines = linesOfOrder(ctx.reader, orders, order.id);
    const gap = orderGap(textOf(order[orders.fields.number]), cents(order[orders.fields.amount]), lines.map((line) => cents(line[orders.lines.fields.amount])));
    if (gap) check.gaps.push({ ...gap, id: order.id });
    for (const line of lines) {
      const covered = lineEntity ? ctx.reader.table(lineEntity).get(textOf(line[orders.lines.fields.line])) : undefined;
      const foreign = covered && level?.parentField ? textOf(covered[level.parentField]) !== textOf(order[orders.fields.project]) : false;
      if (!covered || foreign || (lineEntity && ctx.reader.isHidden(lineEntity, covered.id))) check.orphans.push({ id: line.id, order: textOf(order[orders.fields.number]) });
    }
  }
  return check;
}

/** R-BUD-89: the amount of each order off its lines set to their sum, in one gesture; the count corrected. */
export function fixOrderAmounts(services: BudgetServices, label: string): Result<number> {
  const ctx = budgetContext(services);
  const orders = ctx?.options.orders;
  if (!ctx || !orders) return { ok: true, value: 0 };
  const { gaps } = checkOrders(ctx);
  if (gaps.length === 0) return { ok: true, value: 0 };
  return services.store.tryTx({ label, command: 'budget.orders.check' }, (w) => {
    for (const gap of gaps) w.update(orders.entity, gap.id, { [orders.fields.amount]: gap.total });
    return gaps.length;
  });
}
