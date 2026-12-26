// The spread tool of a work item (R-BUD-40..42): one value per month, all
// amounts or all percentages; Total = the months + what is not allocated.
// What the window shows is what the budget counts for the same values.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { budgetContext, monthNames, monthText } from '../../../application/budget/context';
import { convertedLines, evenLines, saveSpread, spreadOf, spreadTotals } from '../../../application/budget/spread-tool';
import type { ManualLine } from '../../../domain/budget/forecast';
import { amountWithCode, linesOfEntries, percentText, typedEntry } from '../../../domain/budget/manual';
import type { MonthKey } from '../../../domain/util/dates';
import { formatCents } from '../../../domain/util/money';
import { itemLabel } from '../../../domain/work/model';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

const units = (cents: number): string => formatCents(cents);
const textOfLine = (line: ManualLine | undefined): string => (line ? (line.percent ? String(line.value) : units(line.value as number)) : '');

type SpreadMonth = NonNullable<ReturnType<typeof spreadOf>>['months'][number];

export function SpreadDialog({ itemId, total, onClose }: { itemId: string; total?: unknown; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const ctx = budgetContext(app.ws);
  const view = useMemo(() => (ctx ? spreadOf(ctx, itemId) : undefined), [itemId]);
  const [percent, setPercent] = useState(view?.percent ?? false);
  const [totalText, setTotalText] = useState(() => (typeof total === 'string' && total.trim() !== '' ? total : view?.target === null || !view ? '' : units(view.target)));
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries((view?.months ?? []).map(({ month }) => [month, textOfLine(view!.lines.find((line) => line.month === month))])));
  if (!ctx?.work || !view) return null;
  const months = view.months;
  const entries = months.map(({ month }) => ({ month, text: texts[month] ?? '' }));
  const read = linesOfEntries(entries, percent, monthNames(app.ws));
  const typedTotal = typedEntry(totalText, false);
  const base = !typedTotal.blank && 'cents' in typedTotal ? typedTotal.cents : 0;
  const totals = spreadTotals(read.lines, base);
  const fill = (lines: readonly ManualLine[]): void => setTexts(Object.fromEntries(months.map(({ month }) => [month, textOfLine(lines.find((line) => line.month === month))])));
  const switchMode = (toPercent: boolean): void => {
    if (toPercent === percent) return;
    // R-BUD-42: a change of mode converts the values against the Total.
    fill(convertedLines(read.lines, toPercent, totals.total));
    setPercent(toPercent);
  };
  const save = (): void => {
    const result = saveSpread(servicesOf(app), itemId, { entries, percent, total: totalText }, app.t('budget.spread.gesture'));
    if (!result.ok) { void app.notifier.inform(result.refusal.message, { level: 'warning', title: app.t('budget.spread.gesture') }); return; }
    app.notifier.note(app.t('budget.spread.saved'), { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
    onClose();
  };
  const raised = !percent && totals.total > base && read.lines.length > 0;
  // R-SCH-100: on a read-only workspace the window opens locked: everything is shown, nothing is saved.
  const readOnly = app.ws.store.readOnly();
  const locked = readOnly.on ? app.t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const columns: GridColumn<SpreadMonth>[] = [
    { id: 'month', title: app.t('budget.spread.month'), kind: 'text', width: 220, value: (row) => `${monthText(app.ws, row.month)}${row.outside ? ` (${app.t('budget.spread.outside')})` : ''}` },
    { id: 'value', title: app.t('budget.spread.value'), kind: 'text', width: 180, align: 'right', editable: true, series: false, value: (row) => texts[row.month] ?? '' },
  ];
  return (
    <Dialog
      title={app.t('budget.spread.title', { item: itemLabel(ctx.work, view.item) })} onClose={onClose} testId="budget-spread"
      footer={<>
        <Button onClick={onClose}>{app.t('kit.cancel')}</Button>
        <Button disabled={locked ?? false} onClick={() => fill(evenLines(months.map((entry) => entry.month as MonthKey), percent, base))} data-testid="budget-spread-even">{app.t('budget.spread.even')}</Button>
        <Button variant="primary" disabled={locked ?? (view.blocked ? app.say({ code: 'BUD_FC_NEGATIVE', message: '' }) : false)} onClick={save}><span data-autofocus data-testid="budget-spread-save">OK</span></Button>
      </>}
    >
      <div class="stack">
        <label class="field__label">{app.t('budget.spread.total')} ({view.currency}){' '}
          <input class="input input--numeric" value={totalText} readOnly={locked !== undefined} onInput={(event) => setTotalText((event.target as HTMLInputElement).value)} data-testid="budget-spread-total" />
        </label>
        <label class="field__label">
          <select class="input" value={percent ? 'percent' : 'amount'} disabled={locked !== undefined} onChange={(event) => switchMode((event.target as HTMLSelectElement).value === 'percent')} data-testid="budget-spread-mode">
            <option value="amount">{app.t('budget.spread.amounts')}</option>
            <option value="percent">{app.t('budget.spread.percents')}</option>
          </select>
        </label>
        {/* R-BUD-40: the months are a table like another (principle B) - a column of values typed, pasted from a sheet or filled; nothing is written before OK. */}
        <DataGrid<SpreadMonth>
          testId="budget-spread-months" label={app.t('budget.spread.gesture')} columns={columns} rows={months} rowId={(row) => row.month} selectable={false}
          embedded={{ maxRows: 12 }} stateKey="budget.spread" sortable={false} filterable={false} features={{ group: false }}
          onEdit={locked === undefined ? (batch) => setTexts({ ...texts, ...Object.fromEntries(batch.edits.map((edit) => [edit.rowId, String(edit.value ?? '')])) }) : undefined}
        />
        {read.refusal ? <p class="field__error" role="alert">{app.say(read.refusal)}</p> : null}
        <p data-testid="budget-spread-totals">
          {app.t('budget.spread.months')}: {amountWithCode(totals.spread, view.currency)} ({percentText(totals.spreadPercent)} %) · {app.t('budget.spread.unallocated')}: {amountWithCode(totals.unallocated, view.currency)}
        </p>
        {raised ? <p class="muted">{app.t('budget.spread.raised', { total: amountWithCode(totals.total, view.currency) })}</p> : null}
      </div>
    </Dialog>
  );
}
