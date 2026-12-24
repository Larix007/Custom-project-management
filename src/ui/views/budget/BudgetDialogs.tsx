// The overlay of the budget: shows the dialog a command asked for, and says
// what an order just changed means for the entries that cite it (R-BUD-88).
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { orderImpacts } from '../../../application/budget/order-report';
import { useApp } from '../../shell/app-context';
import { CurrenciesDialog } from './CurrenciesDialog';
import { EntryDialog } from './EntryDialog';
import { PeriodDialog } from './PeriodDialog';
import { SpreadDialog } from './SpreadDialog';
import { budgetDialogs, servicesOf } from './state';

export function BudgetDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  const app = useApp();
  useEffect(() => budgetDialogs.subscribe(() => refresh((n) => n + 1)), []);
  // R-BUD-88: after an order changed its amount, its status or its project, the entries that cite its number are counted; none is changed.
  useEffect(() => app.ws.store.subscribe((change) => {
    for (const text of orderImpacts(servicesOf(app), change)) void app.notifier.inform(text, { title: app.t('budget.order.impact.title') });
  }), [app]);
  const { spread, entry, periods, currencies } = budgetDialogs.get();
  const close = (): void => budgetDialogs.set({});
  if (spread) return <SpreadDialog itemId={spread.itemId} total={spread.total} onClose={close} />;
  if (entry) return <EntryDialog projectId={entry.projectId} preset={entry.preset} onClose={close} />;
  if (periods) return <PeriodDialog onClose={close} />;
  if (currencies) return <CurrenciesDialog onClose={close} />;
  return null;
}
