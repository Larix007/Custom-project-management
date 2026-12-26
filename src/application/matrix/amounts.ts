// Use case: a gesture over the item cells of a mode of amounts (R-SMX-48,
// R-SMX-49; Smx_CostView.TakesGesture, HandleCells, CheckCell). Every cell is
// read first and nothing is written unless all are accepted: EVERY refusal is
// reported, not only the first (R-SMX-60). Typing, pasting, filling and the
// Delete key all come through here; an empty entry is an amount of 0.
import { classifyEntry } from '../../domain/matrix/cells';
import { matrixRefusal } from '../../domain/matrix/messages';
import { modeByKey } from '../../domain/matrix/modes';
import type { MatrixMode } from '../../domain/matrix/options';
import type { Rec, Refusal } from '../../domain/model/records';
import { readField } from '../../domain/records';
import { parseNumberInput } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { itemLabel, itemOfType, statusContext, typeName } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import { budgetContext } from '../budget/context';
import { costCell, isCostField } from '../budget/cost-cells';
import { withReader, type MatrixContext } from './context';
import type { EntryOptions, EntryRefused, EntryReport, MatrixEntry } from './edits';

/** What a cell asks: a refusal, an amount to write, or nothing (the cell already shows it). */
type Checked = { refusal: Refusal } | { item: Rec; amount: number } | undefined;

const modeFieldOf = (ctx: MatrixContext, mode: MatrixMode): string => {
  const fields = ctx.work.options.item.fields as unknown as Record<string, string | undefined>;
  return mode.field ? fields[mode.field] ?? mode.field : '';
};

/** One cell, the checks in the order of the original: as it is shown, a date, no item, a locked state, then the number itself. */
function checkCell(ctx: MatrixContext, mode: MatrixMode, entry: MatrixEntry, options: EntryOptions): Checked {
  const { target, value: typed } = entry;
  const work = ctx.work;
  const no = (...args: Parameters<typeof matrixRefusal>): Checked => ({ refusal: matrixRefusal(...args) });
  if (target.kind === 'total') return no('MX_TOTAL');
  if (target.kind === 'fixed') return undefined;
  const blank = isBlank(typed);
  // The cells of the sub-items show nothing in this mode: an empty entry leaves them as they are.
  if (target.kind === 'sub') return blank ? undefined : no('MX_SUB_NO_AMOUNT');
  const fields = work.options.item.fields;
  const modeField = modeFieldOf(ctx, mode);
  const def = work.reader.entityDef(work.options.item.entity);
  const item = itemOfType(work, { level: ctx.level, id: target.rowId }, target.typeId);
  const budget = budgetContext(ctx.services, work.reader);
  const cost = item && budget && isCostField(budget, modeField) ? costCell(budget, item) : undefined;
  const typedNumber = parseNumberInput(typed);
  // The amount is read by the rule of its field (the same as in the form): it is stored the way the field stores it.
  const read = def && !blank ? readField(def, modeField, clean(typed), { lists: work.lists, monthFirst: options.monthFirst }) : { ok: true as const, value: 0 };
  const unreadable = !read.ok || (!typedNumber.ok && typedNumber.reason !== 'empty');
  const amount = read.ok && typeof read.value === 'number' ? read.value : 0;
  const shown = item ? (cost ? cost.value : item[modeField] ?? 0) : 0;
  // Dom_CostView.SameShown: a cell typed as it was shown changes nothing, locked or not; an empty one shows 0.
  if (!unreadable && (item || blank) && amount === shown) return undefined;
  // R-SMX-48 (Dom_CostView.FormatRefusal): a percentage, then a date, is no amount - whatever a number reader would make of it.
  if (clean(typed).includes('%')) return no('MX_AMOUNT_PERCENT');
  if (unreadable && classifyEntry(typed, () => undefined, options.monthFirst).kind === 'date') return no('MX_AMOUNT_DATE');
  if (!item) {
    const type = work.options.types ? work.reader.table(work.options.types.entity).get(target.typeId) : undefined;
    return no('MX_NO_ITEM_FOR', { type: typeName(work, type), what: mode.label, variant: mode.kind });
  }
  // R-SMX-49: a locked cost names the tool that changes it: the spread of the item, else its form.
  const tool = cost?.tool ? { tool: cost.tool, item: item.id, label: itemLabel(work, item) } : {};
  const status = statusContext(work);
  if (isClosed(status, item[fields.status])) {
    const state = isCancelled(status, item[fields.status]) ? options.words.cancelled : options.words.done;
    return no('MX_AMOUNT_CLOSED', { state, ...tool });
  }
  if (cost?.manual) {
    // V-285: the amount typed waits in the spread window, when it reads as one and is in the currency of that window.
    return no('MX_AMOUNT_MANUAL', { ...tool, ...(cost.state === 'manual' && !unreadable && amount >= 0 ? { total: clean(typed) || '0' } : {}) });
  }
  if (cost?.state === 'converted') return no('MX_AMOUNT_CONVERTED', { currency: cost.currency, project: cost.projectCurrency, ...tool });
  if (unreadable) return no(!typedNumber.ok && typedNumber.reason === 'ambiguous' ? 'MX_AMOUNT_AMBIGUOUS' : 'MX_AMOUNT_INVALID', { value: clean(typed) });
  if (amount < 0) return no('MX_AMOUNT_INVALID', { value: clean(typed) });
  return { item, amount };
}

/** The whole gesture, in one history entry; `written` counts the items whose amount changes. */
export function applyAmounts(ctx: MatrixContext, entries: readonly MatrixEntry[], options: EntryOptions): EntryReport {
  const store = ctx.services.store;
  const mode = modeByKey(ctx.options.modes, options.mode);
  const live = withReader(ctx, store);
  const refusals: EntryRefused[] = [];
  const amounts = new Map<string, { target: MatrixEntry['target']; amount: number }>();
  for (const entry of entries) {
    if (entry.target.kind !== 'fixed' && !store.table(ctx.level.entity).get(entry.target.rowId)) continue;
    const checked = checkCell(live, mode, entry, options);
    if (!checked) continue;
    if ('refusal' in checked) refusals.push({ target: entry.target, refusal: checked.refusal });
    // An item shown on several rows is written once.
    else if (!amounts.has(checked.item.id)) amounts.set(checked.item.id, { target: entry.target, amount: checked.amount });
  }
  if (refusals.length > 0) return { written: 0, created: 0, refusals };
  if (options.dryRun || amounts.size === 0) return { written: amounts.size, created: 0, refusals };
  const modeField = modeFieldOf(ctx, mode);
  let current: MatrixEntry['target'] | undefined;
  const result = store.tryTx(options.gesture, (w) => {
    for (const [id, { target, amount }] of amounts) {
      current = target;
      w.update(ctx.work.options.item.entity, id, { [modeField]: amount });
    }
    return w.gesture.id;
  });
  if (result.ok) return { written: amounts.size, created: 0, refusals, gestureId: result.value };
  return { written: 0, created: 0, refusals: [{ target: current ?? entries[0]!.target, refusal: result.refusal }] };
}
