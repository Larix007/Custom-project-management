// The Budget section of the form of a work item (F-SCH-15, R-SCH-99,
// R-SCH-100): the cost and the estimate, the gap between them, what the
// budget puts on months and what it counts without a month, in the currency
// of the project; Spread... (in the manual mode only) and Open Budget. A
// tab of the record drawer: every pack whose budget counts a forecast of its
// work items gets it.
import type { JSX } from 'preact';
import { budgetContext } from '../../../application/budget/context';
import { itemBudgetSummary } from '../../../application/budget/item-summary';
import { Button } from '../../kit/Button';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import type { RecordPanelProps } from '../../shell/plugins';
import { servicesOf } from './state';

export function hasItemBudget(app: App, entity: string): boolean {
  const ctx = budgetContext(servicesOf(app));
  return ctx?.options.forecast !== undefined && ctx.work?.options.item.entity === entity;
}

export function ItemBudgetPanel({ entity, id }: RecordPanelProps): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const summary = itemBudgetSummary(servicesOf(app), id);
  if (!summary) return null;
  const selection = { entity, ids: [id] };
  const label = (key: string): string => app.ws.store.entityDef(entity)?.fields.find((field) => field.key === key)?.label ?? key;
  const fields = budgetContext(servicesOf(app))!.options.forecast!.fields;
  const lines: [string, string, string][] = [
    ['cost', label(fields.cost), summary.cost],
    ...(fields.estimate ? [['estimate', label(fields.estimate), summary.estimate] as [string, string, string], ['gap', t('budget.item.gap'), summary.gap] as [string, string, string]] : []),
    ['months', t('budget.item.months'), summary.months],
    ['notDated', t('budget.item.notDated'), summary.notDated],
  ];
  return (
    <div class="stack" data-testid="item-budget-panel">
      {/* A few named figures of ONE record, not rows of a table: a description list (the grid is for tables, principle B). */}
      <dl class="figures">
        {lines.map(([key, name, value]) => (
          <div key={key} class="figures__line"><dt>{name}</dt><dd class="numeric" data-testid={`item-budget-${key}`}>{value}</dd></div>
        ))}
      </dl>
      {summary.review ? <p class="field__error" role="alert">{t('budget.item.review')}</p> : null}
      <div class="cluster">
        {/* R-SCH-100: Spread... is offered in the manual mode only; the window opens locked on a read-only workspace. */}
        <Button disabled={summary.manual ? false : t('budget.item.spreadOff')} onClick={() => void app.run('budget.spread', { selection })} data-testid="item-budget-spread">{t('budget.spread.open')}</Button>
        <Button onClick={() => void app.run('budget.open', { selection })} data-testid="item-budget-open">{t('budget.open')}</Button>
      </div>
    </div>
  );
}
