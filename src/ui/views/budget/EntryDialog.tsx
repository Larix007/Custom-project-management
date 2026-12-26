// The entry form of the budget (F-BUD-14, F-BUD-15, R-BUD-18): one amount on
// one line and one month, through the same plan as a typed cell, a paste or
// an import. Opened on a cell, it shows the entry the cell holds — or lets
// the user pick one when it holds several (R-BUD-16) —, changes it, moves it
// to another line, or deletes it (an entry of the scenario typed one month at a
// time keeps its month, and its line in a closed month: R-BUD-19, R-BUD-24).
// The form asks what the plan asks:
// the reason of a change in a closed month (R-BUD-25), the amount under a
// purchase order (R-BUD-90), whether an amount is added beside the entry a
// month already holds, and whether an entry may leave its item (R-BUD-18).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { budgetContext, monthText } from '../../../application/budget/context';
import type { EntryAnswers, EntryStep, PlanOutcome } from '../../../application/budget/entries';
import { dimensionEntity, dimensionLabel, natureOf, type StoredEntry } from '../../../application/budget/ledger';
import { citedOrderWarning } from '../../../application/budget/order-report';
import { cellEntries, deleteEntry, entryComment, entryReference, formRefusal, isMove, leaveQuestion, openedEntries, saveForm } from '../../../application/budget/pivot-cell';
import { reasonPrompt } from '../../../application/budget/pivot-edit';
import { entryChoices, entryText } from '../../../domain/budget/actuals';
import { totalOf } from '../../../domain/budget/entries';
import { budgetRefusal } from '../../../domain/budget/messages';
import type { LedgerDimension } from '../../../domain/budget/options';
import { isMonthKey, type MonthKey } from '../../../domain/util/dates';
import { formatCents } from '../../../domain/util/money';
import { rootIdOf } from '../../../domain/work/model';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf, type EntryPreset } from './state';

const NEW_ENTRY = '';

export function EntryDialog({ projectId, preset, create, onClose }: { projectId: string; preset?: EntryPreset; create?: boolean; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const ctx = budgetContext(app.ws);
  const scenarios = ctx ? ctx.lists.offered(ctx.options.scenarios.list, preset?.scenario ?? '').filter((value) => natureOf(ctx, value.value) !== 'computed') : [];
  // F-BUD-15: the entries the cell held when the form opened; the first is shown, the others are picked.
  // F-BUD-13 (Add Entry): none is opened — the form is a new entry on the line and the month of the cell, and Save asks about what the month holds (R-BUD-16).
  const [held] = useState<StoredEntry[]>(() => (ctx ? openedEntries(ctx, projectId, preset, create === true) : []));
  const [picked, setPicked] = useState(held[0]?.id ?? NEW_ENTRY);
  const original = held.find((entry) => entry.id === picked);
  const amountOf = (entry: StoredEntry | undefined): string => (entry ? formatCents(entry.amount) : '');
  const [scenario, setScenario] = useState(preset?.scenario ?? scenarios.find((value) => ctx && natureOf(ctx, value.value) === 'actual')?.value ?? scenarios[0]?.value ?? '');
  const [dims, setDims] = useState<Record<string, string>>(preset?.dims ?? {});
  const [month, setMonth] = useState(preset?.month ?? '');
  const [amount, setAmount] = useState(amountOf(original));
  const [order, setOrder] = useState(original?.order ?? '');
  const [reference, setReference] = useState(ctx && original ? entryReference(ctx, original) : '');
  const [comments, setComments] = useState(ctx && original ? entryComment(ctx, original) : '');
  const [reason, setReason] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  if (!ctx) return null;
  const { ledger } = ctx.options;
  const services = servicesOf(app);
  const words = { order: app.t('budget.order.word'), noOrder: app.t('budget.order.none') };
  const text = (event: Event): string => (event.target as HTMLInputElement).value;
  const pick = (id: string): void => {
    const entry = held.find((candidate) => candidate.id === id);
    setPicked(id);
    setAmount(amountOf(entry));
    setOrder(entry?.order ?? '');
    setReference(entry ? entryReference(ctx, entry) : '');
    setComments(entry ? entryComment(ctx, entry) : '');
    if (entry) { setScenario(entry.scenario); setDims(entry.dims); setMonth(entry.month ?? ''); }
  };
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
  // frm_budget_entry: the caption says whether an entry is added or the one opened is edited.
  const title = app.t(original ? 'budget.entry.title.edit' : 'budget.entry.title.add');
  /** Runs a plan until it is written or refused, asking what it asks. */
  const run = async (perform: (answers: EntryAnswers) => PlanOutcome): Promise<void> => {
    const answers: EntryAnswers = reason === null ? {} : { reason };
    for (;;) {
      const outcome = perform(answers);
      if (outcome.kind === 'refused') return void app.notifier.inform(outcome.refusal.message, { level: 'warning', title });
      if (outcome.kind === 'written') {
        app.notifier.note(app.t(outcome.deleted > 0 && outcome.written === 0 ? 'budget.entry.deleted' : 'budget.entry.saved'), { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
        // R-BUD-91: an order in another currency is cited as typed, with a word.
        const word = outcome.written > 0 && ledger.fields.order ? citedOrderWarning(services, projectId, order) : '';
        if (word !== '') void app.notifier.inform(word, { title: app.t('budget.currency.word') });
        return onClose();
      }
      if (outcome.question === 'reason') {
        // R-BUD-25: the reason is typed in the form, then Save again.
        setPrompt(reasonPrompt(services, outcome.months, outcome.changes));
        setReason(reason ?? '');
        return;
      }
      // R-BUD-90: an amount typed on a line a purchase order covers.
      if (!(await app.notifier.confirm(app.t('budget.order.under', { count: outcome.coverage.count, amounts: outcome.coverage.amounts, line: outcome.coverage.label }), { title: app.t('budget.order.under.title') }))) return;
      answers.underOrder = true;
    }
  };
  const save = async (): Promise<void> => {
    if (!isMonthKey(month)) return void app.notifier.inform(app.say(budgetRefusal('BUD_MONTH_REQUIRED')), { level: 'warning', title });
    const step: EntryStep = { project: projectId, scenario, dims, month: month as MonthKey, amount, ...(ledger.fields.order ? { order } : {}), ...(ledger.fields.sourceReference ? { sourceReference: reference } : {}), ...(ledger.fields.comments ? { comments } : {}) };
    // R-BUD-19, R-BUD-24: what the form refuses of the entry it was opened on is said before any question is asked.
    const refused = formRefusal(services, ctx, { original, step });
    if (refused) return void app.notifier.inform(refused.message, { level: 'warning', title });
    const moving = isMove(ctx, { original, step });
    let beside = false;
    if (original && moving) {
      // R-BUD-18: an entry that leaves its item or its line for a level above is asked about.
      const question = leaveQuestion(services, ctx, { original, step });
      if (question !== '' && !(await app.notifier.confirm(question, { title: app.t('budget.leave.title') }))) return;
    }
    // R-BUD-16: a month that already holds an entry: add another beside it, or replace its amount (never for an entry that moves).
    if (natureOf(ctx, scenario) === 'actual' && amount.trim() !== '' && (!original || moving)) {
      const there = cellEntries(ctx, projectId, { scenario, dims, month: month as MonthKey }).filter((entry) => entry.id !== original?.id);
      const params = { month: monthText(app.ws, month as MonthKey), count: there.length, total: formatCents(totalOf(there), { group: ',' }), new: entryText(null, order, words).replace('(none) ', `${amount.trim()} `), entry: there[0] ? entryText(there[0].amount, there[0].order, words) : '' };
      if (there.length > 0 && moving) {
        if (!(await app.notifier.confirm(app.t(there.length === 1 ? 'budget.held.movingOne' : 'budget.held.movingMany', params), { title: app.t('budget.held.title'), yes: app.t('kit.ok'), no: app.t('kit.cancel') }))) return;
        beside = true;
      } else if (there.length === 1) {
        const answer = await app.notifier.ask(app.t('budget.held.one', params), { title: app.t('budget.held.title'), yes: app.t('budget.held.add'), no: app.t('budget.held.replace'), cancel: true });
        if (answer === 'cancel') return;
        step.target = answer === 'no' ? { id: there[0]!.id } : 'new';
      } else if (there.length > 1) {
        if (!(await app.notifier.confirm(app.t('budget.held.many', params), { title: app.t('budget.held.title'), yes: app.t('kit.ok'), no: app.t('kit.cancel') }))) return;
        step.target = 'new';
      }
    }
    await run((answers) => saveForm(services, ctx, { original, step }, { label: app.t('budget.entry.gesture'), command: 'budget.entry' }, answers, beside));
  };
  const remove = async (): Promise<void> => {
    if (!original) return;
    if (!(await app.notifier.confirm(app.t('budget.entry.deleteQuestion', { entry: entryText(original.amount, original.order, words), month: original.month ? monthText(app.ws, original.month) : '' }), { title, destructive: true, yes: app.t('budget.entry.delete'), no: app.t('kit.cancel') }))) return;
    await run((answers) => deleteEntry(services, projectId, original, { label: app.t('budget.entry.deleteGesture'), command: 'budget.entry' }, answers));
  };
  const pickerChoices = entryChoices(held, held.map((entry) => entryComment(ctx, entry)), words);
  const field = (label: string, control: JSX.Element): JSX.Element => <label class="field__label" style={{ display: 'block' }}>{label}{' '}{control}</label>;
  return (
    <Dialog
      title={title} onClose={onClose} testId="budget-entry"
      footer={<>
        {original ? <Button onClick={() => void remove()} data-testid="budget-entry-delete">{app.t('budget.entry.delete')}</Button> : null}
        <Button onClick={onClose}>{app.t('kit.cancel')}</Button>
        <Button variant="primary" onClick={() => void save()}><span data-autofocus data-testid="budget-entry-save">{app.t('budget.entry.save')}</span></Button>
      </>}
    >
      <div class="stack" data-testid="budget-entry-form" data-mode={original ? 'edit' : 'add'}>
        {held.length > 1 ? (
          <>
            <p class="muted" data-testid="budget-entry-note">{app.t('budget.choice.note', { month: held[0]!.month ? monthText(app.ws, held[0]!.month) : '', count: held.length, total: formatCents(totalOf(held), { group: ',' }) })}</p>
            {field(app.t('budget.choice.caption'), (
              <select class="input" value={picked} onChange={(event) => pick(text(event))} data-testid="budget-entry-pick">
                {held.map((entry, index) => <option key={entry.id} value={entry.id}>{pickerChoices[index]}</option>)}
                <option value={NEW_ENTRY}>{app.t('budget.choice.new')}</option>
              </select>
            ))}
          </>
        ) : null}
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
        {ledger.fields.sourceReference ? field(app.t('budget.entry.reference'), <input class="input" value={reference} onInput={(event) => setReference(text(event))} data-testid="budget-entry-reference" />) : null}
        {ledger.fields.comments ? field(app.t('budget.entry.comments'), <input class="input" value={comments} onInput={(event) => setComments(text(event))} data-testid="budget-entry-comments" />) : null}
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
