// The filters of the report (R-VAR-01, R-VAR-26, R-VAR-41, R-VAR-43,
// C-VAR-01..06): the version of the baseline, the total of the project, the
// status month, kept in the settings the pack names (the project and the
// version are shared with the budget screens), and the thresholds of the
// monthly alerts. A window that changes several of them is one gesture.
import { ok, refusal, refused, type Result } from '../../domain/model/records';
import { isMonthKey, type MonthKey } from '../../domain/util/dates';
import { alertLimits, limitOf, type AlertLimits } from '../../domain/variance/alerts';
import { typedStatusMonth } from '../../domain/variance/earned';
import { chosenVersion } from '../../domain/variance/entries';
import type { VarianceContext } from './context';

export const FILTERS_COMMAND = 'variance.filters';

export interface VarianceFilters {
  /** The version of the baseline asked for; 0: the active one. */
  version: number;
  showTotal: boolean;
  /** null: the last full month. */
  statusMonth: MonthKey | null;
}

/** C-VAR-02..04: the filters as stored; what does not read takes its default. */
export function readFilters(ctx: VarianceContext): VarianceFilters {
  const { settings } = ctx.services;
  const names = ctx.options.filters;
  const month = names.statusMonthSetting ? settings.get<unknown>(names.statusMonthSetting, null) : null;
  return {
    version: names.versionSetting ? chosenVersion(settings.get<unknown>(names.versionSetting, null)) : 0,
    showTotal: names.totalSetting ? settings.get<unknown>(names.totalSetting, false) === true : false,
    statusMonth: isMonthKey(month) ? month : typedStatusMonth(month) ?? null,
  };
}

/** What the window of the filters holds, as typed. */
export interface TypedFilters {
  version: string;
  showTotal: boolean;
  statusMonth: string;
}

export function typedFilters(filters: VarianceFilters): TypedFilters {
  return { version: filters.version > 0 ? String(filters.version) : '', showTotal: filters.showTotal, statusMonth: filters.statusMonth ?? '' };
}

/**
 * R-VAR-01, R-VAR-26, R-VAR-43: the filters typed, checked; a field left as it
 * was is not checked again. The version is empty or a whole number from 1.
 */
export function checkFilters(ctx: VarianceContext, typed: TypedFilters, before: TypedFilters): Result<VarianceFilters> {
  const { i18n } = ctx.services;
  const current = readFilters(ctx);
  let version = current.version;
  if (typed.version.trim() !== before.version.trim()) {
    const text = typed.version.trim();
    version = text === '' ? 0 : /^\d{1,5}$/.test(text) ? chosenVersion(Number(text)) : -1;
    if (version < 0 || (text !== '' && version === 0)) return refused(refusal('VAR_VERSION', i18n.t('refusal.VAR_VERSION'), { field: 'version' }));
  }
  let statusMonth = current.statusMonth;
  if (typed.statusMonth.trim() !== before.statusMonth.trim()) {
    const month = typedStatusMonth(typed.statusMonth);
    if (month === undefined) return refused(refusal('VAR_STATUS_MONTH', i18n.t('refusal.VAR_STATUS_MONTH'), { field: 'statusMonth' }));
    statusMonth = month;
  }
  return ok({ version, showTotal: typed.showTotal, statusMonth });
}

/** R-VAR-43: the filters are written, each setting only when it differs; several changes are one gesture of the history. */
export function saveFilters(ctx: VarianceContext, filters: VarianceFilters): Result<number> {
  const { settings, store, i18n } = ctx.services;
  const names = ctx.options.filters;
  const current = readFilters(ctx);
  const writes: [string, unknown][] = [];
  if (names.versionSetting && filters.version !== current.version) writes.push([names.versionSetting, filters.version > 0 ? filters.version : null]);
  if (names.totalSetting && filters.showTotal !== current.showTotal) writes.push([names.totalSetting, filters.showTotal]);
  if (names.statusMonthSetting && filters.statusMonth !== current.statusMonth) writes.push([names.statusMonthSetting, filters.statusMonth]);
  if (writes.length === 0) return ok(0);
  let failed: Result<number> | null = null;
  store.group({ label: i18n.t('variance.gesture.filters'), command: FILTERS_COMMAND }, () => {
    for (const [key, value] of writes) {
      const written = settings.set(key, value);
      if (!written.ok) { failed = refused(written.refusal); return; }
    }
  });
  return failed ?? ok(writes.length);
}

/**
 * R-VAR-41, C-VAR-05, C-VAR-06: the thresholds in force: the settings the
 * pack names, else its own defaults; 0 turns a threshold off, what does not
 * read as a number of 0 or more takes the default.
 */
export function limitsOf(ctx: VarianceContext): AlertLimits {
  const { settings } = ctx.services;
  const { alerts } = ctx.options;
  const amount = limitOf(alerts.amountSetting ? settings.get<unknown>(alerts.amountSetting, undefined) : undefined, alerts.amount);
  const percent = limitOf(alerts.percentSetting ? settings.get<unknown>(alerts.percentSetting, undefined) : undefined, alerts.percent);
  return alertLimits(amount, percent);
}
