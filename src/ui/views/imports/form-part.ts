// C-SCH-59: `imports.estimate`, a line of the window of a work item: what its
// estimate rows add up to by cost category ("ECE (CAD): Labour 1,200.00 /
// Direct services 0.00 / Material 0.00 / Tooling 0.00"). Read only; the
// section names the field that holds the currency code as its first key.
import { breakdownText, itemEstimateBreakdown } from '../../../application/imports/estimate-breakdown';
import type { FormPart } from '../../../application/plugins/form-parts';
import { formatCents } from '../../../domain/util/money';
import type { App } from '../../shell/app-model';

export const estimatePart: FormPart<App> = {
  info(app, input, keys) {
    if (!input.record) return [];
    const breakdown = itemEstimateBreakdown(app.ws, input.entity, input.record);
    if (!breakdown) return [];
    const formats = app.formats();
    const currency = keys?.[0] ? String(input.draft[keys[0]] ?? '').trim() : '';
    const value = breakdownText(breakdown, {
      none: app.t('imports.breakdown.none'), head: app.t('imports.breakdown.head'), currency,
      amount: (amount) => formatCents(Math.round(amount * 100), { group: formats.group, decimal: formats.decimal }),
    });
    return [{ key: 'estimate', label: '', value, note: true }];
  },
};
