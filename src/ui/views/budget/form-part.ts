// F-SCH-15: `budget.item`, the Budget lines of the window of a work item: the
// gap to the estimate follows the cost as it is typed; what the budget puts
// on months and counts without a month is the item as saved. Named by the
// window of the pack (`features.forms`); the buttons are commands.
import { budgetContext } from '../../../application/budget/context';
import { defaultCurrency } from '../../../application/budget/forecast';
import { liveItemBudget, hasItemForecast } from '../../../application/budget/item-form';
import { reopenQuestion } from '../../../application/budget/orders';
import type { FormPart } from '../../../application/plugins/form-parts';
import type { App } from '../../shell/app-model';
import { servicesOf } from './state';

export const itemBudgetPart: FormPart<App> = {
  info(app, input) {
    const services = servicesOf(app);
    if (!hasItemForecast(services, input.entity)) return [];
    const live = liveItemBudget(services, { record: input.record, draft: input.draft });
    if (!live) return [];
    const { t } = app;
    return [
      { key: 'gap', label: t('budget.item.gap'), value: live.gap },
      { key: 'months', label: t('budget.item.months'), value: live.months, tip: t('budget.item.monthsTip', { value: live.months }) },
      { key: 'notDated', label: t('budget.item.notDated'), value: live.notDated, tip: t('budget.item.notDatedTip', { value: live.notDated }) },
      ...(live.review ? [{ key: 'review', label: '', value: t('budget.item.review'), note: true }] : []),
    ];
  },
};

/**
 * R-BUD-87: `budget.order`, the form of an order asks before a closed or cancelled order goes back to an
 * open status (it counts again in the committed amount of its project); a No gives the form back as typed.
 */
export const orderPart: FormPart<App> = {
  questions(app, input, save) {
    const question = reopenQuestion(servicesOf(app), input.entity, input.record, save.values);
    return question ? [question] : [];
  },
};

/**
 * R-DAT-56, C-CFG-34: `budget.currency`, the form of a new project opens on the default currency of the
 * workspace (Ref_Projects.NewValues); the store writes the same when the field is left empty.
 */
export const rootCurrencyPart: FormPart<App> = {
  defaults(app, input) {
    const ctx = budgetContext(servicesOf(app));
    const field = ctx?.options.currencies?.projectField;
    if (!ctx || !field || input.mode !== 'create' || input.entity !== ctx.work?.levels[0]?.entity) return undefined;
    const code = defaultCurrency(ctx);
    return code === '' ? undefined : { [field]: code };
  },
};
