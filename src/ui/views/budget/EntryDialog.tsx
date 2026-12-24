// The entry form of the budget (R-BUD-18): one amount on one line and one
// month, through the same plan as a typed cell, a paste or an import. The
// form asks what the plan asks: the reason of a change in a closed month
// (R-BUD-25), the amount under a purchase order (R-BUD-90), and whether an
// amount is added beside the entry a month already holds (R-BUD-16).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { budgetContext } from '../../../application/budget/context';
import { lineEntries, saveEntry, type EntryAnswers, type EntryStep } from '../../../application/budget/entries';
import { dimensionEntity, dimensionLabel, natureOf } from '../../../application/budget/ledger';
import { citedOrderWarning } from '../../../application/budget/order-report';
import { budgetRefusal } from '../../../domain/budget/messages';
import { monthLabel } from '../../../domain/budget/periods';
import type { LedgerDimension } from '../../../domain/budget/options';
import { isMonthKey, type MonthKey } from '../../../domain/util/dates';
import { formatCents } from '../../../domain/util/money';
import { rootIdOf } from '../../../domain/work/model';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export function EntryDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const ctx = budgetContext(app.ws);
  const scenarios = ctx ? ctx.lists.offered(ctx.options.scenarios.list, '').filter((value) => natureOf(ctx, value.value) !== 'computed') : [];
  const [scenario, setScenario] = useState(scenarios.find((value) => ctx && natureOf(ctx, value.value) === 'actual')?.value ?? scenarios[0]?.value ?? '');
  const [dims, setDims] = useState<Record<string, string>>({});
  const [month, setMonth] = useState('');
  const [amount, setAmount] = useState('');
  const [order, setOrder] = useState('');
  const [comments, setComments] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  if (!ctx) return null;
  const { ledger } = ctx.options;
  const text = (event: Event): string => (event.target as HTMLInputElement).value;
  // What a dimension offers: the values of its list, the lines of the project, the items of the line chosen.
  const choices = (dimension: LedgerDimension): { value: string; label: string }[] => {
    if (dimension.kind === 'value') return dimension.list ? ctx.lists.offered(dimension.list, dims[dimension.key] ?? '').map((value) => ({ value: value.value, label: ctx.lists.label(dimension.list!, value.value) || value.value })) : [];
    const entity = dimensionEntity(ctx, dimension);
    const work = ctx.work;
    if (!entity || !work) return [];
    const lineKey = ledger.dimensions.find((candidate) => candidate.kind === 'line')?.key;
    return ctx.reader.table(entity).all().filter((rec) => {
      if (dimension.kind === 'item') return rootIdOf(work, rec) === projectId && (!lineKey || !dims[lineKey] || Object.values(rec).includes(dims[lineKey]));
      const level = work.levels.find((candidate) => candidate.entity === entity);
      return !level?.parentField || rec[level.parentField] === projectId;
    }).map((rec) => ({ value: rec.id, label: dimensionLabel(ctx, dimension, rec.id) }));
  };
  const save = async (): Promise<void> => {
    const title = app.t('budget.entry.title');
    if (!isMonthKey(month)) return void app.notifier.inform(app.say(budgetRefusal('BUD_MONTH_REQUIRED')), { level: 'warning', title });
    const step: EntryStep = { project: projectId, scenario, dims, month: month as MonthKey, amount, ...(ledger.fields.order ? { order } : {}), ...(ledger.fields.comments ? { comments } : {}) };
    // R-BUD-16: a month that already holds an entry: add another beside it, or replace its amount.
    if (natureOf(ctx, scenario) === 'actual' && amount.trim() !== '') {
      const held = lineEntries(ctx, projectId, { scenario, dims }).filter((entry) => entry.month === month);
      if (held.length === 1) {
        const answer = await app.notifier.ask(app.t('budget.held.one', { month: monthLabel(month as MonthKey), entry: formatCents(held[0]!.amount, { group: ',' }) }), { title: app.t('budget.held.title'), yes: app.t('budget.held.replace'), no: app.t('budget.held.add'), cancel: true });
        if (answer === 'cancel') return;
        step.target = answer === 'yes' ? { id: held[0]!.id } : 'new';
      } else if (held.length > 1) {
        if (!(await app.notifier.confirm(app.t('budget.held.many', { count: held.length, month: monthLabel(month as MonthKey) }), { title: app.t('budget.held.title') }))) return;
        step.target = 'new';
      }
    }
    const answers: EntryAnswers = reason === null ? {} : { reason };
    for (;;) {
      const outcome = saveEntry(servicesOf(app), step, { label: app.t('budget.entry.gesture'), command: 'budget.entry' }, answers);
      if (outcome.kind === 'refused') return void app.notifier.inform(outcome.refusal.message, { level: 'warning', title });
      if (outcome.kind === 'written') {
        app.notifier.note(app.t(outcome.deleted > 0 && outcome.written === 0 ? 'budget.entry.deleted' : 'budget.entry.saved'), { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
        // R-BUD-91: an order in another currency is cited as typed, with a word.
        const word = outcome.written > 0 && ledger.fields.order ? citedOrderWarning(servicesOf(app), projectId, order) : '';
        if (word !== '') void app.notifier.inform(word, { title: app.t('budget.currency.word') });
        return onClose();
      }
      if (outcome.question === 'reason') {
        // R-BUD-25: the reason is typed in the form, then Save again.
        const one = outcome.changes.length === 1;
        const amountText = (value: number | null): string => (value === null ? app.t('budget.entry.none') : formatCents(value, { group: ',' }));
        setPrompt(one
          ? app.t('budget.correction.prompt.one', { month: monthLabel(outcome.months[0]!), old: amountText(outcome.changes[0]!.old), next: amountText(outcome.changes[0]!.next) })
          : app.t('budget.correction.prompt.many', { months: outcome.months.map((held) => monthLabel(held)).join(', '), count: outcome.changes.length }));
        setReason(reason ?? '');
        return;
      }
      // R-BUD-90: an amount typed on a line a purchase order covers.
      if (!(await app.notifier.confirm(app.t('budget.order.under', { count: outcome.coverage.count, amounts: outcome.coverage.amounts, line: outcome.line }), { title: app.t('budget.order.under.title') }))) return;
      answers.underOrder = true;
    }
  };
  const field = (label: string, control: JSX.Element): JSX.Element => <label class="field__label" style={{ display: 'block' }}>{label}{' '}{control}</label>;
  return (
    <Dialog
      title={app.t('budget.entry.title')} onClose={onClose} testId="budget-entry"
      footer={<>
        <Button onClick={onClose}>{app.t('kit.cancel')}</Button>
        <Button variant="primary" onClick={() => void save()}><span data-autofocus data-testid="budget-entry-save">{app.t('budget.entry.save')}</span></Button>
      </>}
    >
      <div class="stack">
        {field(app.t('budget.entry.scenario'), (
          <select class="input" value={scenario} onChange={(event) => setScenario(text(event))} data-testid="budget-entry-scenario">
            {scenarios.map((value) => <option key={value.value} value={value.value}>{ctx.lists.label(ctx.options.scenarios.list, value.value) || value.value}</option>)}
          </select>
        ))}
        {ledger.dimensions.map((dimension) => field(dimension.label, (
          <select class="input" value={dims[dimension.key] ?? ''} onChange={(event) => setDims({ ...dims, [dimension.key]: text(event) })} data-testid={`budget-entry-${dimension.key}`}>
            <option value="" />
            {choices(dimension).map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
        )))}
        {field(app.t('budget.entry.month'), <input type="month" class="input" value={month} onInput={(event) => setMonth(text(event))} data-testid="budget-entry-month" />)}
        {field(app.t('budget.entry.amount'), <input class="input input--numeric" value={amount} onInput={(event) => setAmount(text(event))} data-testid="budget-entry-amount" />)}
        {ledger.fields.order ? field(app.t('budget.entry.order'), <input class="input" value={order} onInput={(event) => setOrder(text(event))} data-testid="budget-entry-order" />) : null}
        {ledger.fields.comments ? field(app.t('budget.entry.comments'), <input class="input" value={comments} onInput={(event) => setComments(text(event))} />) : null}
        {reason === null ? null : (
          <>
            <p role="alert">{prompt}</p>
            {field(app.t('budget.correction.reason'), <input class="input" value={reason} onInput={(event) => setReason(text(event))} data-testid="budget-entry-reason" />)}
          </>
        )}
      </div>
    </Dialog>
  );
}
