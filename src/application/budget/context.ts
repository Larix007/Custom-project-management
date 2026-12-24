// The budget rules read the workspace through one context: the store, the
// options of the pack as the workspace changed them, the lists, the settings
// and the work items the computed scenario is made of. Built on demand: the
// configuration may change while the application runs.
import type { BudgetOptions } from '../../domain/budget/options';
import { DEFAULT_PERIOD_RULES, type PeriodRules } from '../../domain/budget/periods';
import type { PeriodContext } from '../../domain/budget/actuals';
import type { ListLookup, Reader, SettingReader } from '../../domain/model/reading';
import { monthKey, today, type MonthKey } from '../../domain/util/dates';
import type { WorkContext } from '../../domain/work/model';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf } from '../work/context';

export const BUDGET_FEATURE = 'budget';

export type BudgetServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

export interface BudgetContext {
  reader: Reader;
  options: BudgetOptions;
  lists: ListLookup;
  settings: SettingReader;
  /** The work items, when the pack has some. */
  work?: WorkContext;
}

/** The budget options of the workspace; undefined when the pack has no budget. */
export function budgetOptions(services: Pick<KernelServices, 'config'>): BudgetOptions | undefined {
  const options = services.config.feature<BudgetOptions>(BUDGET_FEATURE);
  return options && options.ledger && options.scenarios ? options : undefined;
}

/** The context of the rules, reading through `reader` (the store, or the writer of a transaction). */
export function budgetContext(services: Omit<BudgetServices, 'i18n'>, reader: Reader = services.store): BudgetContext | undefined {
  const options = budgetOptions(services);
  if (!options) return undefined;
  return { reader, options, lists: services.lists, settings: services.settings, work: contextOf(services, reader) };
}

export function periodRules(options: BudgetOptions): PeriodRules {
  return { openMonthsMax: options.periods?.openMonthsMax ?? DEFAULT_PERIOD_RULES.openMonthsMax, offerFromDay: options.periods?.offerFromDay ?? DEFAULT_PERIOD_RULES.offerFromDay };
}

/** Today as the budget reads it: the date of the work rules when the pack has some (a setting may replace the clock). */
export function budgetToday(services: BudgetServices, ctx: BudgetContext) {
  return ctx.work ? todayOf(services, ctx.work) : today(services.clock);
}

/** The calendar of periods today: the stored closed month, the current month, the rules. */
export function periodContext(services: BudgetServices, ctx: BudgetContext): PeriodContext {
  const setting = ctx.options.periods?.closedThroughSetting;
  return { stored: setting ? ctx.settings.get(setting, null) : null, current: monthKey(budgetToday(services, ctx)) as MonthKey, rules: periodRules(ctx.options) };
}
