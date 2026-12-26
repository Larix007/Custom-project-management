// The budget plugged into the data (architecture § 5.2): the rules of the
// ledger, of the cost of a work item, of the currencies and of the purchase
// orders run inside every transaction — the same for the form, the grid, a
// paste and an import.
import { codeProblem, normalizedCode, typedRate } from '../../domain/budget/currency';
import { conflictProblem, entryProblem } from '../../domain/budget/entries';
import { followsEstimate, holdsAmount, initialCost, isRefusedCost } from '../../domain/budget/forecast';
import { monthsProblem } from '../../domain/budget/manual';
import { budgetRefusal } from '../../domain/budget/messages';
import { effective } from '../../domain/data/effective';
import { isEmptyValue } from '../../domain/data/values';
import { SETTING_ENTITY } from '../../domain/model/kernel';
import type { Refusal } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { formatDecimal } from '../../domain/util/decimal';
import type { Cents } from '../../domain/util/money';
import { clean, textOf } from '../../domain/util/text';
import { lineLabel, rootIdOf } from '../../domain/work/model';
import { refusalText } from '../i18n/i18n';
import { setLevelPastHook } from '../work/level-past';
import { budgetContext, budgetOptions, type BudgetContext, type BudgetServices } from './context';
import { deletionProblem } from './currencies';
import { journalFollowRule } from './journal-follow';
import { levelPastHookOf } from './level-past';
import { defaultCurrency, itemCurrency, kindOfItem, manualLines, projectCurrency } from './forecast';
import { entryOfRec, isDerivedRec, natureOf, projectEntries } from './ledger';
import { orderRules } from './orders';
import { BUDGET_TEXTS } from './texts';

const cents = (value: unknown): Cents | null => (typeof value === 'number' ? value : null);

/**
 * R-SCH-94: the cost of an item in manual spread, typed below what its months hold (amounts, percentages or both, as
 * the budget counts them): refused wherever it is typed - the form, a cost cell, a paste. A cost of 0, empty or
 * negative takes any months; the spread tool writes its months first and raises the cost to them. What an archive
 * brings back is taken as stored.
 */
function costBelowMonths(ctx: BudgetContext, write: Parameters<NonNullable<StoreRule['onWrite']>>[0], label: string): Refusal | null {
  const forecast = ctx.options.forecast!;
  const { cost, mode } = forecast.fields;
  if (!forecast.spread || !mode || write.gesture.asStored || write.gesture.system || !write.before) return null;
  const changed = write.before[cost] !== write.after[cost] || write.before[mode] !== write.after[mode];
  const typed = cents(write.after[cost]);
  if (!changed || typed === null || kindOfItem(ctx, write.after) !== 'manual') return null;
  const lines = manualLines(ctx, write.after.id).map(({ month, value, percent }) => ({ month, value, percent }));
  const code = itemCurrency(ctx, write.after, rootIdOf(ctx.work!, write.after));
  const problem = monthsProblem(lines, typed, label, code);
  return problem ? { ...problem, field: cost } : null;
}

/** Why a currency cannot become the default by a plain write of the setting: unknown, or its rate is not 1 (it was not rebased). */
function defaultCurrencyProblem(ctx: BudgetContext, code: string): Refusal | null {
  const currencies = ctx.options.currencies!;
  const target = ctx.reader.table(currencies.entity).all().find((rec) => normalizedCode(rec.id) === code);
  if (!target) return budgetRefusal('BUD_CUR_DEFAULT_UNKNOWN', { code });
  const rate = typedRate(target[currencies.fields.rate]).rate;
  return rate !== null && formatDecimal(rate) === '1' ? null : budgetRefusal('BUD_CUR_DEFAULT_BY_COMMAND', { code });
}

export function installBudget(services: BudgetServices): void {
  const { store } = services;
  // R-SCH-57: a change of level of a type keeps the past of the budget on the old items.
  const past = levelPastHookOf(services);
  if (past) setLevelPastHook(store, past);
  // The engine's wording of the budget, for every use case that speaks (a pack label of the same key wins).
  const texts = services.i18n as { register?: (locale: 'en' | 'fr', dictionary: Record<string, string>) => void };
  texts.register?.('en', BUDGET_TEXTS.en);
  texts.register?.('fr', BUDGET_TEXTS.fr);
  const worded = (refusal: Refusal): Refusal => ({ ...refusal, message: refusalText(services.i18n, refusal) });
  const rules: StoreRule[] = [...orderRules(services).map((rule): StoreRule => ({
    ...rule,
    onWrite: rule.onWrite ? (write) => { const refusal = rule.onWrite!(write); return refusal ? worded(refusal) : undefined; } : undefined,
  }))];

  // R-BUD-06, R-BUD-07: an entry typed is valid and sits at the one level of its slot, wherever it is written from.
  rules.push({
    name: 'budget.ledger',
    onWrite(write) {
      const options = budgetOptions(services);
      if (!options || write.entity !== options.ledger.entity || write.gesture.system) return;
      const ctx = budgetContext(services, write.reader)!;
      const { fields, sourceList } = options.ledger;
      if (isDerivedRec(ctx, write.after) || (fields.source && sourceList && ctx.lists.hasRole(sourceList, write.after[fields.source], 'adjustment'))) return;
      if (natureOf(ctx, write.after[fields.scenario]) === 'computed') return;
      const entry = entryOfRec(ctx, write.after);
      const label = write.def.fields.find((field) => field.key === fields.scenario)?.label ?? 'Scenario';
      const problem = entryProblem(options, ctx.lists, entry, label);
      if (problem) return worded(problem);
      const conflict = conflictProblem(options, entry, projectEntries(ctx, textOf(write.after[fields.project]), { includeHidden: true }));
      return conflict ? worded(conflict.refusal) : undefined;
    },
  });

  // R-BUD-27, R-DAT-56, R-DAT-59: the cost of a work item.
  rules.push({
    name: 'budget.itemCost',
    onWrite(write) {
      const ctx = budgetContext(services, write.reader);
      const forecast = ctx?.options.forecast;
      if (!ctx?.work || !forecast || write.entity !== ctx.work.options.item.entity) return;
      const { cost, estimate, currency } = forecast.fields;
      const before = write.before;
      const typed = cents(write.after[cost]);
      const label = write.def.fields.find((field) => field.key === cost)?.label ?? cost;
      if ((!before || before[cost] !== write.after[cost]) && isRefusedCost(typed, before ? cents(before[cost]) : null)) {
        return worded(budgetRefusal('BUD_COST_NEGATIVE', { label }, { field: cost }));
      }
      // R-SCH-94 (Dom_ManualSpread.MonthsProblem, V-227): a cost typed is never below the months of a manual spread.
      const below = costBelowMonths(ctx, write, label);
      if (below) return worded(below);
      if (estimate) {
        // The cost starts from the estimate and follows it until it is changed by hand.
        const costTouched = !!before && before[cost] !== write.after[cost];
        const estimateChanged = !before || before[estimate] !== write.after[estimate];
        const follows = before ? followsEstimate(cents(before[cost]), cents(before[estimate])) : isEmptyValue(write.after[cost]);
        if (estimateChanged && follows && !costTouched && !isEmptyValue(write.after[estimate])) write.set(cost, initialCost(cents(write.after[estimate])));
      }
      // R-SCH-87 (Sch_Activities.AddRowWith, V-234): an item without an estimate costs 0, written at its creation;
      // a record that comes back as it was stored keeps the cost it had, even empty.
      if (!before && forecast.costStartsAtZero && !write.gesture.asStored && isEmptyValue(write.after[cost])) write.set(cost, 0);
      // The currency of an item is written with its first amount: the amount keeps it if the one of the project changes.
      if (currency && isEmptyValue(write.after[currency]) && holdsAmount(cents(write.after[cost]))) {
        const code = projectCurrency(ctx, rootIdOf(ctx.work, write.after));
        if (code !== '' && ctx.options.currencies && write.reader.table(ctx.options.currencies.entity).get(code)) write.set(currency, code);
      }
      return undefined;
    },
  });

  // R-DAT-53, R-DAT-54, R-DAT-56, R-DAT-57: the currencies.
  rules.push({
    name: 'budget.currency',
    onWrite(write) {
      const ctx = budgetContext(services, write.reader);
      const currencies = ctx?.options.currencies;
      if (!ctx || !currencies) return;
      if (write.entity === currencies.entity) {
        if (!write.before) {
          const existing = write.reader.table(currencies.entity).all().filter((rec) => rec.id !== write.after.id).map((rec) => rec.id);
          const problem = codeProblem(write.after.id, existing);
          if (problem) return worded(problem);
        }
        const rate = typedRate(write.after[currencies.fields.rate]);
        if (rate.refusal) return worded({ ...rate.refusal, field: currencies.fields.rate });
        const text = rate.rate === null ? null : formatDecimal(rate.rate);
        if (!isEmptyValue(write.after[currencies.fields.rate]) && write.after[currencies.fields.rate] !== text) write.set(currencies.fields.rate, text);
        return undefined;
      }
      if (write.entity === SETTING_ENTITY) {
        // C-DAT-settings (R-DAT-57): the default currency is one of the currencies and reads 1 the moment it becomes the default —
        // what "Set as Default" writes after it rebased every rate; typed anywhere else, every amount would be re-read 1:1.
        if (write.after.key !== currencies.defaultSetting || write.gesture.asStored || write.gesture.system) return undefined;
        const code = normalizedCode(write.after.value);
        if (code === '' || (write.before && normalizedCode(write.before.value) === code)) return undefined;
        const problem = defaultCurrencyProblem(ctx, code);
        return problem ? worded({ ...problem, field: 'value' }) : undefined;
      }
      const root = ctx.work?.levels[0];
      const field = currencies.projectField;
      if (root && field && write.entity === root.entity && !write.before && !write.gesture.asStored && isEmptyValue(write.after[field])) {
        // R-DAT-56, C-CFG-34: a new project STORES the default currency, whatever creates it (form, grid, import): a
        // later "Set as Default" only rebases the rates (R-DAT-57) and never relabels its amounts.
        const code = defaultCurrency(ctx);
        if (code !== '' && write.reader.table(currencies.entity).get(code)) write.set(field, code);
      }
      if (root && field && write.entity === root.entity && write.before) {
        // R-DAT-56: the budget currency of a project no longer changes once it has budget entries.
        const was = normalizedCode(effective(write.reader, ctx.settings, root.entity, write.before, field));
        const now = normalizedCode(effective(write.reader, ctx.settings, root.entity, write.after, field));
        if (was !== now) {
          const count = write.reader.table(ctx.options.ledger.entity).find(ctx.options.ledger.fields.project, write.after.id).filter((rec) => !isDerivedRec(ctx, rec)).length;
          const label = ctx.work ? lineLabel(ctx.work, { level: root, id: write.after.id }) : write.after.id;
          if (count > 0) return worded(budgetRefusal('BUD_CUR_LOCKED', { project: label, old: was, next: now, count, variant: count === 1 ? 'one' : 'many' }, { field }));
        }
      }
      return undefined;
    },
    onRemove(removed) {
      const ctx = budgetContext(services, removed.reader);
      const currencies = ctx?.options.currencies;
      if (!ctx || !currencies) return;
      if (removed.entity === SETTING_ENTITY) {
        // The setting given back to its delivered value is a change of default currency like another.
        if (removed.rec.key !== currencies.defaultSetting || removed.purge) return;
        const delivered = normalizedCode(services.settings.def(currencies.defaultSetting)?.default);
        const back = delivered === '' || delivered === normalizedCode(removed.rec.value) ? null : defaultCurrencyProblem(ctx, delivered);
        return back ? worded(back) : undefined;
      }
      if (removed.entity !== currencies.entity) return;
      const problem = deletionProblem(ctx, removed.rec.id);
      return problem ? worded(problem) : undefined;
    },
  });

  // R-BUD-35, R-BUD-40: a manual line is never negative.
  rules.push({
    name: 'budget.spreadLine',
    onWrite(write) {
      const spread = budgetOptions(services)?.forecast?.spread;
      if (!spread || write.entity !== spread.entity) return;
      const amount = cents(write.after[spread.fields.amount]);
      const percent = spread.fields.percent ? write.after[spread.fields.percent] : null;
      const changed = !write.before || write.before[spread.fields.amount] !== write.after[spread.fields.amount] || (spread.fields.percent && write.before[spread.fields.percent] !== percent);
      if (changed && ((amount !== null && amount < 0) || (typeof percent === 'number' && percent < 0))) return worded(budgetRefusal('BUD_SPREAD_NEGATIVE', { line: clean(write.after[spread.fields.month]) }));
      return undefined;
    },
  });

  // F-DAT-18, R-DAT-83: the journal of the corrections follows the key of the line it names.
  rules.push(journalFollowRule(services));

  for (const rule of rules) store.addRule(rule);
}
