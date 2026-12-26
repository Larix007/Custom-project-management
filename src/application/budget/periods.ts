// The calendar of the periods of the actuals (R-BUD-21..24): the months are
// closed one by one, oldest first, reopened newest first; from a day of the
// month on, the previous month still open is offered for closing, once per
// month and per session. One shared setting holds "closed through".
import { budgetRefusal } from '../../domain/budget/messages';
import { closedThrough, monthState, monthToClose, monthToOffer, monthToReopen, type MonthState } from '../../domain/budget/periods';
import type { Refusal } from '../../domain/model/records';
import { addMonthsToKey, monthKey, type MonthKey } from '../../domain/util/dates';
import { refusalText } from '../i18n/i18n';
import { budgetContext, budgetToday, monthText, periodRules, type BudgetContext, type BudgetServices } from './context';
import { natureOf } from './ledger';
import { firstTime } from './warnings';

export interface PeriodStatus {
  current: MonthKey;
  closedThrough: MonthKey;
  /** The month Close Month would close; null when the oldest open month has not ended. */
  toClose: MonthKey | null;
  /** The month Reopen Month would reopen; null when the closed month is as old as a month can be open. */
  toReopen: MonthKey | null;
  stateOf(month: MonthKey): MonthState;
  /** "Actuals closed through: Oct 2026". */
  text: string;
}

export function periodStatus(services: BudgetServices): PeriodStatus | undefined {
  const ctx = budgetContext(services);
  const periods = ctx?.options.periods;
  if (!ctx || !periods) return undefined;
  const rules = periodRules(ctx.options);
  const current = monthKey(budgetToday(services, ctx));
  const stored = ctx.settings.get(periods.closedThroughSetting, '');
  const closed = closedThrough(stored, current, rules);
  return {
    current, closedThrough: closed, toClose: monthToClose(stored, current, rules).month, toReopen: monthToReopen(stored, current, rules).month,
    stateOf: (month) => monthState(month, stored, current, rules),
    text: services.i18n.t('budget.closedThrough', { month: monthText(services, closed) }),
  };
}

export type PeriodOutcome = { ok: true; month: MonthKey; closedThrough: MonthKey; text: string } | { ok: false; refusal: Refusal };

const refused = (services: BudgetServices, refusal: Refusal): PeriodOutcome => ({ ok: false, refusal: { ...refusal, message: refusalText(services.i18n, refusal) } });

function store(services: BudgetServices, setting: string, month: MonthKey, text: string): Refusal | null {
  // The setting and its line of the history are one gesture, named by what happened.
  const result = services.store.group({ label: text, command: 'budget.period' }, () => services.settings.set(setting, month));
  return result.ok ? null : result.refusal;
}

/** R-BUD-23: closes the oldest open month that has ended. `how` says where the gesture came from ("Close Month", "offered on the 20th"). */
export function closeMonth(services: BudgetServices, how = 'Close Month'): PeriodOutcome {
  const ctx = budgetContext(services);
  const periods = ctx?.options.periods;
  if (!ctx || !periods) return refused(services, budgetRefusal('BUD_NOTHING_TO_CLOSE', { month: '', current: '' }));
  const rules = periodRules(ctx.options);
  const current = monthKey(budgetToday(services, ctx));
  const target = monthToClose(ctx.settings.get(periods.closedThroughSetting, ''), current, rules);
  if (!target.month) return refused(services, budgetRefusal('BUD_NOTHING_TO_CLOSE', { month: monthText(services, target.oldestOpen), current: monthText(services, current) }));
  const text = services.i18n.t('budget.close.log', { month: monthText(services, target.month), author: services.user(), how });
  const problem = store(services, periods.closedThroughSetting, target.month, text);
  return problem ? refused(services, problem) : { ok: true, month: target.month, closedThrough: target.month, text };
}

/** R-BUD-23: reopens the newest closed month, never beyond the months that can be open. */
export function reopenMonth(services: BudgetServices): PeriodOutcome {
  const ctx = budgetContext(services);
  const periods = ctx?.options.periods;
  if (!ctx || !periods) return refused(services, budgetRefusal('BUD_NOTHING_TO_REOPEN', { month: '', previous: '', current: '', max: 0 }));
  const rules = periodRules(ctx.options);
  const current = monthKey(budgetToday(services, ctx));
  const target = monthToReopen(ctx.settings.get(periods.closedThroughSetting, ''), current, rules);
  if (!target.month) {
    return refused(services, budgetRefusal('BUD_NOTHING_TO_REOPEN', { month: monthText(services, target.closed), previous: monthText(services, addMonthsToKey(current, -1)), current: monthText(services, current), max: rules.openMonthsMax }));
  }
  const before = addMonthsToKey(target.month, -1);
  const text = services.i18n.t('budget.reopen.log', { month: monthText(services, target.month), author: services.user(), previous: monthText(services, before) });
  const problem = store(services, periods.closedThroughSetting, before, text);
  return problem ? refused(services, problem) : { ok: true, month: target.month, closedThrough: before, text };
}

/** The questions Close Month and Reopen Month ask before they act. */
export function periodQuestion(services: BudgetServices, kind: 'close' | 'reopen' | 'offer', month: MonthKey): string {
  return services.i18n.t(`budget.${kind}.question`, { month: monthText(services, month) });
}

/** True when an amount of the actuals is typed in the month, in any project. */
function holdsActuals(ctx: BudgetContext, month: MonthKey): boolean {
  const { entity, fields } = ctx.options.ledger;
  return ctx.reader.table(entity).all().some((rec) => rec[fields.month] === month && natureOf(ctx, rec[fields.scenario]) === 'actual' && !ctx.reader.isHidden(entity, rec.id));
}

/** R-BUD-24: the month to offer for closing now, once per month and per session; null otherwise. */
export function monthOffered(services: BudgetServices): MonthKey | null {
  const ctx = budgetContext(services);
  const periods = ctx?.options.periods;
  if (!ctx || !periods) return null;
  const month = monthToOffer(ctx.settings.get(periods.closedThroughSetting, ''), budgetToday(services, ctx), periodRules(ctx.options));
  // Nothing was spent yet: a question about closing would only stand before the first entry.
  if (month && periods.offerNeedsActuals && !holdsActuals(ctx, month)) return null;
  return month && firstTime(services.store, `offer:${month}`) ? month : null;
}
