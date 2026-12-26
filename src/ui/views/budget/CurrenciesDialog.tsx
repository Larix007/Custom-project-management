// The currencies (F-VAR-19..23): the list with the rate of each towards the
// default one, Add, Edit rate, Delete and Set as Default.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { budgetContext } from '../../../application/budget/context';
import { addCurrency, currencyRows, deleteCurrencies, setDefaultCurrency, setRate, type CurrencyOutcome } from '../../../application/budget/currencies';
import { defaultCurrency } from '../../../application/budget/forecast';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

type CurrencyRow = ReturnType<typeof currencyRows>[number];

export function CurrenciesDialog({ onClose }: { onClose(): void }): JSX.Element | null {
  const app = useApp();
  const [, refresh] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [rate, setRateText] = useState('');
  const ctx = budgetContext(app.ws);
  if (!ctx?.options.currencies) return null;
  const services = servicesOf(app);
  const pivot = defaultCurrency(ctx);
  const readOnly = app.ws.store.readOnly().on;
  const tell = (outcome: CurrencyOutcome): boolean => {
    if (outcome.ok) app.notifier.note(outcome.text, { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo').then(() => refresh((n) => n + 1)) } });
    else void app.notifier.inform(outcome.refusal.message, { level: 'warning', title: app.t('budget.currency.title') });
    refresh((n) => n + 1);
    return outcome.ok;
  };
  const one = (): string | undefined => {
    if (selected.length === 1) return selected[0];
    void app.notifier.inform(app.t('budget.currency.selectOne'), { level: 'warning', title: app.t('budget.currency.title') });
    return undefined;
  };
  const add = (): void => { if (tell(addCurrency(services, code, rate))) { setCode(''); setRateText(''); } };
  const edit = (): void => { const id = one(); if (id) tell(setRate(services, id, rate)); };
  const makeDefault = async (): Promise<void> => {
    const id = one();
    if (!id) return;
    if (id !== pivot && !(await app.notifier.confirm(app.t('budget.currency.default.question', { code: id }), { title: app.t('budget.currency.title') }))) return;
    tell(setDefaultCurrency(services, id));
  };
  const remove = async (): Promise<void> => {
    if (selected.length === 0) return void app.notifier.inform(app.t('budget.currency.selectSome'), { level: 'warning', title: app.t('budget.currency.title') });
    if (!(await app.notifier.confirm(app.t('budget.currency.delete.question', { names: selected.join(', ') }), { title: app.t('budget.currency.title'), destructive: true }))) return;
    if (tell(deleteCurrencies(services, selected))) setSelected([]);
  };
  const columns: GridColumn<CurrencyRow>[] = [
    { id: 'code', title: app.t('budget.currency.code'), kind: 'text', width: 110, value: (row) => row.code },
    { id: 'rate', title: app.t('budget.currency.rate'), kind: 'text', width: 150, align: 'right', value: (row) => row.rate },
    { id: 'default', title: app.t('budget.currency.default'), kind: 'text', width: 110, value: (row) => (row.isDefault ? app.t('budget.currency.yes') : '') },
    { id: 'updatedOn', title: app.t('budget.currency.updatedOn'), kind: 'text', width: 180, value: (row) => row.updatedOn },
  ];
  return (
    <Dialog title={app.t('budget.currency.title')} onClose={onClose} wide testId="budget-currencies" footer={<Button variant="primary" onClick={onClose}><span data-autofocus>{app.t('kit.close')}</span></Button>}>
      <div class="stack">
        <p class="muted">{app.t('budget.currency.context', { code: pivot })}</p>
        {/* The currencies are a table like another (principle B): the rows selected are those the buttons act on. */}
        <DataGrid<CurrencyRow>
          testId="budget-currencies-list" label={app.t('budget.currency.title')} columns={columns} rows={currencyRows(ctx)} rowId={(row) => row.code}
          embedded={{ maxRows: 8 }} stateKey="budget.currencies" features={{ fill: false }} rowAttributes={(row) => ({ 'data-testid': `budget-currency-${row.code}` })}
          onSelectionChange={(codes) => setSelected(codes)}
        />
        {readOnly ? null : (
          <>
            <div class="row">
              <label class="field__label">{app.t('budget.currency.codeField')}{' '}<input class="input" size={4} value={code} onInput={(event) => setCode((event.target as HTMLInputElement).value)} data-testid="budget-currency-code" /></label>
              <label class="field__label">{app.t('budget.currency.rateField', { default: pivot })}{' '}<input class="input input--numeric" size={10} value={rate} onInput={(event) => setRateText((event.target as HTMLInputElement).value)} data-testid="budget-currency-rate" /></label>
            </div>
            <div class="row">
              <Button onClick={add} data-testid="budget-currency-add">{app.t('budget.currency.add')}</Button>
              <Button onClick={edit} data-testid="budget-currency-edit">{app.t('budget.currency.edit')}</Button>
              <Button onClick={() => void remove()} data-testid="budget-currency-delete">{app.t('budget.currency.delete')}</Button>
              <Button onClick={() => void makeDefault()} data-testid="budget-currency-default">{app.t('budget.currency.setDefault')}</Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
