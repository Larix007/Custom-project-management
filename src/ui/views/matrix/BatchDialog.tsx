// The batch creation of items from a matrix, in the three steps of the
// original wizard (F-SCH-35..37, F-SMX-41): 1. the lines; 2. the types and
// the values the new items share; 3. the review, where a row is taken out,
// then ONE gesture. Back and Next keep what was removed in the review while
// its pair stays selected and what was edited there (Edit…) keeps its values
// (R-SCH-128). One amount may be typed for all, unless the lines are in
// several currencies (R-SCH-126). The checks are those of the work engine
// and of the matrix (reviewDrafts / createBatch / commonProblem): nothing is
// decided here.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { MatrixModel } from '../../../application/matrix/model';
import { amountCaption, batchAmount, commonProblem, severalCurrencies } from '../../../application/matrix/batch';
import { buildDraft, createBatch, draftKey, editDraft, reviewDrafts, sortedReview, type Draft } from '../../../application/work/batch';
import { batchSummary, mergeText } from '../../../domain/matrix/batch';
import { alreadyOnText, isToCreate, mergeKeys } from '../../../domain/work/batch';
import { lineLabel } from '../../../domain/work/model';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { BatchRowEditor } from './BatchRowEditor';

export interface BatchProps {
  model: MatrixModel;
  /** The lines ticked at opening (the rows selected, or every row shown). */
  rowIds: readonly string[];
  /** The type ticked at opening (the column the menu was opened on). */
  typeId?: string;
  onClose(): void;
}

type Step = 1 | 2 | 3;
const DATES = ['start', 'end', 'completedOn'] as const;
type DateKey = (typeof DATES)[number];

export function BatchDialog({ model, rowIds, typeId, onClose }: BatchProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { work, level, services } = model.ctx;
  const [step, setStep] = useState<Step>(rowIds.length > 0 ? 2 : 1);
  const [lines, setLines] = useState<string[]>([...rowIds]);
  const [types, setTypes] = useState<string[]>(typeId ? [typeId] : []);
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState<Record<DateKey, string>>({ start: '', end: '', completedOn: '' });
  const [comments, setComments] = useState('');
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [amountText, setAmountText] = useState('');
  // R-SCH-128: the drafts edited in the review, by pair; the pairs the review last showed; what Back then Next changed.
  const [edits, setEdits] = useState<ReadonlyMap<string, Draft>>(new Map());
  const [editing, setEditing] = useState<string | null>(null);
  const [shownKeys, setShownKeys] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState('');
  const amount = useMemo(() => batchAmount(model.ctx, lines), [lines.join('|')]);
  const several = severalCurrencies(amount);
  const captions = amount ? { [amount.field]: amount.caption } : {};
  const statuses = work.lists.offered(work.options.statusList).map((value) => value.value);
  const monthFirst = app.formats().monthFirst;
  const dateOf = (key: DateKey): string | null => (typed[key].trim() === '' ? null : parseDateEntry(typed[key], { monthFirst }));
  // R-SCH-126: in order, the first value that does not read is shown on its field.
  const invalid = DATES.find((key) => typed[key].trim() !== '' && dateOf(key) === null);
  // ... then a start after the end, an amount that is no number, negative, or typed for lines in several currencies.
  const problem = invalid ? null : commonProblem(model.ctx, { start: dateOf('start'), end: dateOf('end'), completedOn: dateOf('completedOn') }, amountText, lines);

  const built = useMemo(() => {
    const table = work.options.types ? work.reader.table(work.options.types.entity) : undefined;
    const common = {
      status: status === '' ? undefined : status, start: dateOf('start'), end: dateOf('end'), completedOn: dateOf('completedOn'),
      comments: comments.trim() === '' ? null : comments,
      extra: amount && amountText.trim() !== '' && !several ? { [amount.field]: amountText.trim() } : {},
    };
    const wanted = lines.flatMap((rowId) => types.map((id) => ({ rowId, type: table?.get(id) })).filter((pair) => pair.type !== undefined));
    // R-SCH-128: a row removed in the review stays removed while its pair stays selected.
    const merged = mergeKeys(wanted.map((pair) => draftKey({ level, id: pair.rowId }, pair.type!.id)), new Set(), new Set(), removed);
    // ... and a draft edited there keeps its values: the values of step 2 apply to the others.
    const drafts = wanted.filter((pair) => merged.plan.get(draftKey({ level, id: pair.rowId }, pair.type!.id)) !== 'removed')
      .map((pair) => edits.get(draftKey({ level, id: pair.rowId }, pair.type!.id)) ?? buildDraft(work, { level, id: pair.rowId }, pair.type!, common));
    return { drafts, list: sortedReview(reviewDrafts(services, drafts, captions)), removed: wanted.length - drafts.length };
  }, [types.join('|'), lines.join('|'), status, typed.start, typed.end, typed.completedOn, comments, removed, amountText, several, edits]);
  const editedCount = built.drafts.filter((draft) => draft.edited).length;
  const count = (verdict: string): number => built.list.filter((review) => review.verdict === verdict).length;
  const toCreate = built.list.filter((review) => isToCreate(review.verdict)).length;
  // R-SMX-94: the sentence that sums the batch up, in the nouns of the pack.
  const summary = batchSummary(
    { lines: lines.length, types: types.length, exists: count('exists'), refused: step < 3 ? 0 : count('refused') },
    {
      line: t('matrix.batch.nouns.line'), type: t('matrix.batch.nouns.type'), item: t('matrix.batch.nouns.item'), noLine: t('matrix.batch.sum.noLine'), noType: t('matrix.batch.sum.noType'),
      total: t('matrix.batch.sum.total'), existsOne: t('matrix.batch.sum.existsOne'), exists: t('matrix.batch.sum.exists'), refused: t('matrix.batch.sum.refused'),
    },
  ) + (built.removed > 0 ? t('matrix.batch.sum.removed', { count: built.removed }) : '');
  // C-SCH-43: how many of the chosen lines already hold an item of the type ("2 of 3"); all of them: nothing would be created.
  const alreadyOn = (id: string): number => lines.filter((rowId) => model.cell(rowId, id).item !== undefined).length;

  const create = (): void => {
    const done = createBatch(services, built.drafts, captions);
    if (!done.ok) return void app.notifier.inform(app.say(done.refusal), { title: t('matrix.batch.title'), level: 'warning' });
    onClose();
    app.notifier.note(t('matrix.batch.done', { count: done.value.created.length, skipped: done.value.skipped }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const nextOff = step === 1 ? (lines.length === 0 ? t('matrix.batch.sum.noLine') : false)
    : types.length === 0 ? t('matrix.batch.none') : invalid ? t('matrix.batch.invalidDate', { field: t(`matrix.batch.${invalid}`) }) : problem ? app.say(problem.refusal) : false;
  const next = (): void => {
    setNote('');
    if (step === 1) {
      // R-SMX-94: one amount cannot be in several currencies: it is cleared, and said.
      if (several && amountText.trim() !== '') {
        setAmountText('');
        setNote(t('matrix.batch.amount.cleared', { codes: amount!.codes.join(', ') }));
      }
    } else {
      // R-SCH-128: what Back then Next changed, said only when edits were kept; a pair no longer selected loses its edit.
      const keys = built.drafts.map((draft) => draft.key);
      const merged = mergeKeys(keys, shownKeys, new Set(edits.keys()), new Set());
      if (shownKeys.size > 0) {
        setNote(mergeText(merged.added, merged.dropped, merged.keptEdits, {
          item: t('matrix.batch.nouns.item'), kept: t('matrix.batch.merge.kept'), changed: t('matrix.batch.merge.changed'),
          added: t('matrix.batch.merge.added'), removed: t('matrix.batch.merge.removed'), removedAlso: t('matrix.batch.merge.removedAlso'),
        }));
      }
      setEdits(new Map([...edits].filter(([key]) => keys.includes(key))));
      setShownKeys(new Set(keys));
    }
    setStep((step + 1) as Step);
  };
  const back = (): void => { setNote(''); setEditing(null); setStep((step - 1) as Step); };
  const plural = (key: string, count: number): string => (count <= 0 ? '' : t(`${key}.${count === 1 ? 'one' : 'many'}`, { count }));
  const editedDraft = editing === null ? undefined : built.drafts.find((draft) => draft.key === editing);
  const rowAmount = (draft: Draft): { field: string; caption: string } | undefined => {
    const own = batchAmount(model.ctx, [draft.line.id]);
    return own ? { field: own.field, caption: amountCaption(own) } : undefined;
  };
  const toggle = (list: string[], id: string, on: boolean): string[] => (on ? [...list, id] : list.filter((other) => other !== id));
  const dateRow = (key: DateKey): JSX.Element => (
    <label class="mx-mass__row"><span>{t(`matrix.batch.${key}`)}</span>
      <span>
        <input class="input" value={typed[key]} placeholder="yyyy-mm-dd" aria-invalid={invalid === key} data-testid={`batch-${key}`} onInput={(event) => setTyped({ ...typed, [key]: event.currentTarget.value })} />
        {invalid === key ? <span class="field__error" role="alert" data-testid="batch-problem">{t('matrix.batch.invalidDate', { field: t(`matrix.batch.${key}`) })}</span> : null}
      </span>
    </label>
  );

  return (
    <Dialog
      title={`${t('matrix.batch.title')} - ${t('matrix.batch.step', { step, of: 3 })}`} onClose={onClose} wide testId="matrix-batch"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('kit.cancel')}</Button>
        {step > 1 ? <Button onClick={back} data-testid="batch-back">{t('matrix.batch.back')}</Button> : null}
        {step < 3
          ? <Button variant="primary" disabled={nextOff} onClick={next} data-testid="batch-next">{t('matrix.batch.next')}</Button>
          : <Button variant="primary" disabled={toCreate === 0 || count('refused') > 0 ? t('matrix.batch.none') : false} onClick={create} data-testid="batch-create">{t('matrix.batch.create', { count: toCreate })}</Button>}
      </>}
    >
      <p class="mx-help" data-testid="batch-summary">{summary}</p>
      {note !== '' ? <p class="mx-help" role="status" data-testid="batch-note">{note}</p> : null}
      {step === 1 ? (
        <section data-testid="batch-step-1">
          <h3>{t('matrix.batch.lines', { count: lines.length })}</h3>
          <div class="mx-chooser__list" data-testid="batch-lines">
            {model.rows.map((row) => (
              <label key={row.id} class="mx-batch__type">
                <input type="checkbox" checked={lines.includes(row.id)} data-line={row.id} onChange={(event) => setLines(toggle(lines, row.id, event.currentTarget.checked))} />
                {' '}{lineLabel(work, { level, id: row.id })}
              </label>
            ))}
          </div>
        </section>
      ) : step === 2 ? (
        <div class="mx-batch" data-testid="batch-step-2">
          <section>
            <h3>{t('matrix.batch.types')}</h3>
            <div class="mx-chooser__list" data-testid="batch-types">
              {model.allTypes.map((type) => {
                const on = alreadyOn(type.typeId);
                return (
                  <label key={type.typeId} class="mx-batch__type">
                    <input type="checkbox" checked={types.includes(type.typeId)} data-type={type.typeId} onChange={(event) => setTypes(toggle(types, type.typeId, event.currentTarget.checked))} />
                    {' '}{type.stage ? `${type.stage.name} - ` : ''}{type.name}
                    {on > 0 ? <span class="muted"> ({on === lines.length ? t('matrix.batch.onAll') : t('matrix.batch.onSome', { count: alreadyOnText(on, lines.length) })})</span> : null}
                  </label>
                );
              })}
            </div>
          </section>
          <section>
            <h3>{t('matrix.batch.common')}</h3>
            <label class="mx-mass__row"><span>{t('matrix.batch.status')}</span>
              <select class="input" value={status} onChange={(event) => setStatus(event.currentTarget.value)} data-testid="batch-status">
                <option value="" />
                {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            {DATES.map(dateRow)}
            {amount ? (
              <label class="mx-mass__row"><span>{amountCaption(amount)}</span>
                <span>
                  <input class="input" value={amountText} disabled={several} aria-invalid={problem?.key === 'amount'} data-testid="batch-amount" onInput={(event) => setAmountText(event.currentTarget.value)} />
                  {several ? <span class="muted" data-testid="batch-currencies">{t('matrix.batch.amount.several', { codes: amount.codes.join(', ') })}</span> : null}
                </span>
              </label>
            ) : null}
            {problem ? <p class="field__error" role="alert" data-testid="batch-problem" data-field={problem.key}>{app.say(problem.refusal)}</p> : null}
            <label class="mx-mass__row"><span>{t('matrix.batch.comments')}</span>
              <textarea class="input" rows={3} value={comments} onInput={(event) => setComments(event.currentTarget.value)} data-testid="batch-comments" />
            </label>
            {editedCount > 0 ? <p class="mx-help" data-testid="batch-edited">{plural('matrix.batch.edited', editedCount)}</p> : null}
          </section>
        </div>
      ) : (
        <section data-testid="batch-step-3">
          <h3>{t('matrix.batch.review')}</h3>
          {count('refused') > 0 ? <p class="field__error" role="alert" data-testid="batch-refused">{plural('matrix.batch.refused', count('refused'))}</p> : null}
          <ul class="mx-batch__review" data-testid="batch-review">
            {built.list.slice(0, 200).map((review) => (
              <li key={review.draft.key} data-verdict={review.verdict}>
                {review.label} — {t(`matrix.batch.verdict.${review.verdict}`)}
                {review.problem ? `: ${app.say(review.problem)}` : ''}
                {review.verdict === 'exists' ? null : <>{' '}<Button size="sm" variant="ghost" onClick={() => setEditing(review.draft.key)} data-testid="batch-edit">{t('matrix.batch.edit')}</Button></>}
                {' '}<Button size="sm" variant="ghost" onClick={() => setRemoved(new Set([...removed, review.draft.key]))} data-testid="batch-remove">{t('matrix.batch.remove')}</Button>
              </li>
            ))}
          </ul>
          {editedDraft ? (
            <BatchRowEditor
              key={editedDraft.key} draft={editedDraft} label={built.list.find((review) => review.draft.key === editedDraft.key)?.label ?? ''} statuses={statuses} amount={rowAmount(editedDraft)}
              onCancel={() => setEditing(null)}
              onApply={(patch) => { setEdits(new Map([...edits, [editedDraft.key, editDraft(editedDraft, patch)]])); setEditing(null); }}
            />
          ) : null}
          {built.removed > 0 ? <Button size="sm" variant="ghost" onClick={() => setRemoved(new Set())} data-testid="batch-restore">{t('matrix.batch.restore', { count: built.removed })}</Button> : null}
        </section>
      )}
    </Dialog>
  );
}
