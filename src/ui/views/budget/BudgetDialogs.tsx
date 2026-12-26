// The overlay of the budget: shows the dialog a command asked for. What an
// order just changed means for the entries that cite it (R-BUD-88) is a save
// report the feature plugs in (register.ts), shown by the shell.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { CurrenciesDialog } from './CurrenciesDialog';
import { EntryDialog } from './EntryDialog';
import { PeriodDialog } from './PeriodDialog';
import { SpreadDialog } from './SpreadDialog';
import { budgetDialogs } from './state';

export function BudgetDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => budgetDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { spread, entry, periods, currencies } = budgetDialogs.get();
  const close = (): void => budgetDialogs.set({});
  if (spread) return <SpreadDialog itemId={spread.itemId} total={spread.total} onClose={close} />;
  if (entry) return <EntryDialog projectId={entry.projectId} preset={entry.preset} create={entry.create} onClose={close} />;
  if (periods) return <PeriodDialog onClose={close} />;
  if (currencies) return <CurrenciesDialog onClose={close} />;
  return null;
}
