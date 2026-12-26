// The currencies (R-DAT-51..57, R-VAR-49..60): one rate per currency towards
// the default one, never a silent conversion. Changing the default currency
// rebases every rate in one gesture; a currency in use, the default one or a
// protected one is not deleted. The Budget can be SHOWN in another currency:
// it is then read-only.
import { codeProblem, displayChoiceOf, missingRateRefusal, normalizedCode, rateText, typedRate, withDisplayChoice } from '../../domain/budget/currency';
import { budgetRefusal } from '../../domain/budget/messages';
import type { Refusal } from '../../domain/model/records';
import { factorText, formatDecimal, parseRate, rebaseRate, type Factor } from '../../domain/util/decimal';
import { clean, textOf } from '../../domain/util/text';
import { lineLabel } from '../../domain/work/model';
import { refusalText } from '../i18n/i18n';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { defaultCurrency, factorBetween, projectCurrency } from './forecast';

export interface CurrencyRow {
  code: string;
  /** "1 (default)", "1 CAD = 0.74 USD" or "(no rate)" (R-VAR-54). */
  rate: string;
  isDefault: boolean;
  updatedOn: string;
}

export type CurrencyOutcome = { ok: true; text: string } | { ok: false; refusal: Refusal };

const refused = (services: BudgetServices, refusal: Refusal): CurrencyOutcome => ({ ok: false, refusal: { ...refusal, message: refusalText(services.i18n, refusal) } });

/** R-VAR-54, C-VAR-59: the list of the currencies, in the order of the table. */
export function currencyRows(ctx: BudgetContext): CurrencyRow[] {
  const currencies = ctx.options.currencies;
  if (!currencies) return [];
  const pivot = defaultCurrency(ctx);
  return ctx.reader.table(currencies.entity).all().map((rec) => ({
    code: normalizedCode(rec.id), rate: rateText(rec.id, rec[currencies.fields.rate], pivot), isDefault: normalizedCode(rec.id) === pivot,
    updatedOn: currencies.fields.updatedOn ? textOf(rec[currencies.fields.updatedOn]) : '',
  }));
}

/** R-DAT-52, R-VAR-60: the codes offered in a form: those of the table, then the value a record already carries. */
export function offeredCurrencies(ctx: BudgetContext, held?: unknown): string[] {
  const currencies = ctx.options.currencies;
  const codes = currencies ? ctx.reader.table(currencies.entity).all().map((rec) => normalizedCode(rec.id)) : [];
  const offered = [...new Set(codes.length > 0 ? codes : (currencies?.deliveredCodes ?? currencies?.protectedCodes ?? []).map(normalizedCode))];
  const own = normalizedCode(held);
  if (own !== '' && !offered.includes(own)) offered.push(own);
  return offered;
}

/** F-VAR-20: a new currency, with or without a rate. */
export function addCurrency(services: BudgetServices, code: unknown, rate: unknown): CurrencyOutcome {
  const ctx = budgetContext(services);
  const currencies = ctx?.options.currencies;
  if (!ctx || !currencies) return refused(services, budgetRefusal('BUD_CUR_CODE_EMPTY'));
  const id = normalizedCode(code);
  const problem = codeProblem(code, ctx.reader.table(currencies.entity).all().map((rec) => rec.id));
  if (problem) return refused(services, problem);
  const typed = typedRate(rate);
  if (typed.refusal) return refused(services, typed.refusal);
  const text = services.i18n.t('budget.currency.added', { code: id });
  const result = services.store.tryTx({ label: text, command: 'budget.currency' }, (w) => w.insert(currencies.entity, { id, [currencies.fields.rate]: clean(rate) === '' ? null : clean(rate) }));
  return result.ok ? { ok: true, text } : { ok: false, refusal: result.refusal };
}

/** F-VAR-21: the rate of a currency; blank = no rate. The rate of the default currency is always 1. */
export function setRate(services: BudgetServices, code: string, rate: unknown): CurrencyOutcome {
  const ctx = budgetContext(services);
  const currencies = ctx?.options.currencies;
  if (!ctx || !currencies) return refused(services, budgetRefusal('BUD_CUR_CODE_EMPTY'));
  const id = normalizedCode(code);
  const pivot = defaultCurrency(ctx);
  if (id === pivot) return refused(services, budgetRefusal('BUD_CUR_RATE_OF_DEFAULT', { code: id }));
  const typed = typedRate(rate);
  if (typed.refusal) return refused(services, typed.refusal);
  const value = typed.rate === null ? null : formatDecimal(typed.rate);
  const text = value === null ? services.i18n.t('budget.currency.rate.none', { code: id }) : services.i18n.t('budget.currency.rate.saved', { code: id, rate: value, default: pivot });
  const result = services.store.tryTx({ label: text, command: 'budget.currency' }, (w) => { w.update(currencies.entity, id, { [currencies.fields.rate]: value }); });
  return result.ok ? { ok: true, text } : { ok: false, refusal: result.refusal };
}

/**
 * R-DAT-57, R-VAR-56: Set as Default: the new default currency needs a rate;
 * every rate is divided by its former rate (10 decimals), a currency without
 * a rate stays without, the new default gets 1 — the rates and the setting in
 * ONE gesture, that Undo takes back whole. No amount typed changes.
 */
export function setDefaultCurrency(services: BudgetServices, code: string): CurrencyOutcome {
  const ctx = budgetContext(services);
  const currencies = ctx?.options.currencies;
  if (!ctx || !currencies) return refused(services, budgetRefusal('BUD_CUR_CODE_EMPTY'));
  const id = normalizedCode(code);
  if (id === defaultCurrency(ctx)) return { ok: true, text: services.i18n.t('budget.currency.default.already', { code: id }) };
  const table = ctx.reader.table(currencies.entity);
  const target = table.get(id);
  const pivotRate = target ? parseRate(target[currencies.fields.rate]) : null;
  if (!target || pivotRate === null || pivotRate <= 0n) return refused(services, budgetRefusal('BUD_CUR_DEFAULT_NO_RATE', { code: id }));
  const text = services.i18n.t('budget.currency.default.done', { code: id });
  let refusal: Refusal | undefined;
  services.store.group({ label: text, command: 'budget.currency.default' }, () => {
    const old = defaultCurrency(ctx);
    const rates = services.store.tryTx({ label: text }, (w) => {
      for (const rec of table.all()) {
        const own = normalizedCode(rec.id);
        // The former default currency always read 1, whatever its row held.
        const rate = own === id ? parseRate('1') : rebaseRate(own === old ? parseRate('1') : parseRate(rec[currencies.fields.rate]), pivotRate);
        const value = rate === null ? null : formatDecimal(rate);
        if ((rec[currencies.fields.rate] ?? null) !== value) w.update(currencies.entity, rec.id, { [currencies.fields.rate]: value });
      }
    });
    if (!rates.ok) { refusal = rates.refusal; return; }
    const set = services.settings.set(currencies.defaultSetting, id);
    if (!set.ok) refusal = set.refusal;
  });
  return refusal ? { ok: false, refusal } : { ok: true, text };
}

/** R-VAR-55: why a currency cannot be deleted, or ''. */
export function deletionProblem(ctx: BudgetContext, code: string): Refusal | null {
  const currencies = ctx.options.currencies;
  if (!currencies) return null;
  const id = normalizedCode(code);
  if (id === defaultCurrency(ctx)) return budgetRefusal('BUD_CUR_IS_DEFAULT', { code: id });
  if ((currencies.protectedCodes ?? []).some((held) => normalizedCode(held) === id)) return budgetRefusal('BUD_CUR_PROTECTED', { code: id });
  const places: string[] = [];
  for (const use of currencies.usedBy ?? []) {
    if (!ctx.reader.entityDef(use.entity)) continue;
    const count = ctx.reader.table(use.entity).all({ includeDeleted: true }).filter((rec) => normalizedCode(rec[use.field]) === id).length;
    if (count > 0) places.push(`${count} ${use.label}`);
  }
  return places.length > 0 ? budgetRefusal('BUD_CUR_IN_USE', { code: id, places: places.join(', ') }) : null;
}

/** F-VAR-22: deletes currencies, all or none: the refusal lists every one that cannot be. */
export function deleteCurrencies(services: BudgetServices, codes: readonly string[]): CurrencyOutcome {
  const ctx = budgetContext(services);
  const currencies = ctx?.options.currencies;
  if (!ctx || !currencies) return refused(services, budgetRefusal('BUD_CUR_CODE_EMPTY'));
  const ids = codes.map(normalizedCode);
  const problems = ids.map((id) => deletionProblem(ctx, id)).filter((problem): problem is Refusal => problem !== null);
  if (problems.length > 0) {
    return refused(services, budgetRefusal('BUD_CUR_NOT_DELETED', { problems: problems.map((problem) => `- ${refusalText(services.i18n, problem)}`).join('\n') }));
  }
  const text = services.i18n.t('budget.currency.deleted', { names: ids.join(', ') });
  const result = services.store.tryTx({ label: text, command: 'budget.currency' }, (w) => { for (const id of ids) w.remove(currencies.entity, id); });
  return result.ok ? { ok: true, text } : { ok: false, refusal: result.refusal };
}

export interface DisplayCurrency {
  /** The currency of the project: the one amounts are typed in. */
  project: string;
  /** The currency the amounts are shown in. */
  shown: string;
  factor: Factor;
  /** True when the amounts are converted: the Budget is then read-only (R-VAR-59). */
  converted: boolean;
  /** "1.3514", for the banner. */
  factorText: string;
  readOnlyText: string;
}

/** R-VAR-59: the currency a project is shown in: the choice of the user, else its own. */
export function displayCurrency(services: BudgetServices, projectId: string): DisplayCurrency | undefined {
  const ctx = budgetContext(services);
  if (!ctx) return undefined;
  const own = projectCurrency(ctx, projectId);
  const setting = ctx.options.currencies?.displaySetting;
  const chosen = setting ? displayChoiceOf(ctx.settings.get(setting, ''), projectKey(ctx, projectId)) : '';
  const { factor } = chosen === '' || chosen === own ? { factor: null } : factorBetween(ctx, own, chosen);
  if (!factor) return { project: own, shown: own, factor: { num: 1n, den: 1n }, converted: false, factorText: '1', readOnlyText: '' };
  return { project: own, shown: chosen, factor, converted: true, factorText: factorText(factor), readOnlyText: services.i18n.t('budget.currency.readOnly', { from: own, to: chosen }) };
}

const projectKey = (ctx: BudgetContext, projectId: string): string => {
  const root = ctx.work?.levels[0];
  return root && ctx.work ? lineLabel(ctx.work, { level: root, id: projectId }) : projectId;
};

/** R-VAR-59: chooses the display currency of a project; one without a rate cannot be chosen and nothing changes. */
export function chooseDisplayCurrency(services: BudgetServices, projectId: string, code: string): CurrencyOutcome {
  const ctx = budgetContext(services);
  const setting = ctx?.options.currencies?.displaySetting;
  if (!ctx || !setting) return refused(services, budgetRefusal('BUD_CUR_CODE_EMPTY'));
  const own = projectCurrency(ctx, projectId);
  const chosen = normalizedCode(code);
  if (chosen !== '' && chosen !== own) {
    const { factor, missing } = factorBetween(ctx, own, chosen);
    if (!factor) return refused(services, missingRateRefusal(missing));
  }
  const result = services.settings.set(setting, withDisplayChoice(ctx.settings.get(setting, ''), projectKey(ctx, projectId), chosen === own ? '' : chosen));
  return result.ok ? { ok: true, text: chosen === '' || chosen === own ? own : chosen } : { ok: false, refusal: result.refusal };
}
