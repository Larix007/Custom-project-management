// The batch creation of items from a matrix, in the three steps of the
// original wizard (F-SCH-35..37, F-SMX-41): 1. the lines; 2. the types and
// the values the new items share; 3. the review, where a row is taken out,
// then ONE gesture. Back and Next keep what was removed in the review while
// its pair stays selected (R-SCH-128). The checks are those of the work
// engine (reviewDrafts / createBatch): nothing is decided here.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { MatrixModel } from '../../../application/matrix/model';
import { buildDraft, createBatch, draftKey, reviewDrafts, sortedReview } from '../../../application/work/batch';
import { batchSummary } from '../../../domain/matrix/batch';
import { alreadyOnText, isToCreate, mergeKeys } from '../../../domain/work/batch';
import { lineLabel } from '../../../domain/work/model';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';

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
  const statuses = work.lists.offered(work.options.statusList).map((value) => value.value);
  const monthFirst = app.formats().monthFirst;
  const dateOf = (key: DateKey): string | null => (typed[key].trim() === '' ? null : parseDateEntry(typed[key], { monthFirst }));
  // R-SCH-126: in order, the first value that does not read is shown on its field.
  const invalid = DATES.find((key) => typed[key].trim() !== '' && dateOf(key) === null);

  const built = useMemo(() => {
    const table = work.options.types ? work.reader.table(work.options.types.entity) : undefined;
    const common = {
      status: status === '' ? undefined : status, start: dateOf('start'), end: dateOf('end'), completedOn: dateOf('completedOn'),
      comments: comments.trim() === '' ? null : comments,
    };
    const wanted = lines.flatMap((rowId) => types.map((id) => ({ rowId, type: table?.get(id) })).filter((pair) => pair.type !== undefined));
    // R-SCH-128: a row removed in the review stays removed while its pair stays selected.
    const merged = mergeKeys(wanted.map((pair) => draftKey({ level, id: pair.rowId }, pair.type!.id)), new Set(), new Set(), removed);
    const drafts = wanted.filter((pair) => merged.plan.get(draftKey({ level, id: pair.rowId }, pair.type!.id)) !== 'removed')
      .map((pair) => buildDraft(work, { level, id: pair.rowId }, pair.type!, common));
    return { drafts, list: sortedReview(reviewDrafts(services, drafts)), removed: wanted.length - drafts.length };
  }, [types.join('|'), lines.join('|'), status, typed.start, typed.end, typed.completedOn, comments, removed]);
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
    const done = createBatch(services, built.drafts);
    if (!done.ok) return void app.notifier.inform(app.say(done.refusal), { title: t('matrix.batch.title'), level: 'warning' });
    onClose();
    app.notifier.note(t('matrix.batch.done', { count: done.value.created.length, skipped: done.value.skipped }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const nextOff = step === 1 ? (lines.length === 0 ? t('matrix.batch.sum.noLine') : false)
    : types.length === 0 ? t('matrix.batch.none') : invalid ? t('matrix.batch.invalidDate', { field: t(`matrix.batch.${invalid}`) }) : false;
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
        {step > 1 ? <Button onClick={() => setStep((step - 1) as Step)} data-testid="batch-back">{t('matrix.batch.back')}</Button> : null}
        {step < 3
          ? <Button variant="primary" disabled={nextOff} onClick={() => setStep((step + 1) as Step)} data-testid="batch-next">{t('matrix.batch.next')}</Button>
          : <Button variant="primary" disabled={toCreate === 0 || count('refused') > 0 ? t('matrix.batch.none') : false} onClick={create} data-testid="batch-create">{t('matrix.batch.create', { count: toCreate })}</Button>}
      </>}
    >
      <p class="mx-help" data-testid="batch-summary">{summary}</p>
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
            <label class="mx-mass__row"><span>{t('matrix.batch.comments')}</span>
              <textarea class="input" rows={3} value={comments} onInput={(event) => setComments(event.currentTarget.value)} data-testid="batch-comments" />
            </label>
          </section>
        </div>
      ) : (
        <section data-testid="batch-step-3">
          <h3>{t('matrix.batch.review')}</h3>
          <ul class="mx-batch__review" data-testid="batch-review">
            {built.list.slice(0, 200).map((review) => (
              <li key={review.draft.key} data-verdict={review.verdict}>
                {review.label} — {t(`matrix.batch.verdict.${review.verdict}`)}
                {review.problem ? `: ${app.say(review.problem)}` : ''}
                {' '}<Button size="sm" variant="ghost" onClick={() => setRemoved(new Set([...removed, review.draft.key]))} data-testid="batch-remove">{t('matrix.batch.remove')}</Button>
              </li>
            ))}
          </ul>
          {built.removed > 0 ? <Button size="sm" variant="ghost" onClick={() => setRemoved(new Set())} data-testid="batch-restore">{t('matrix.batch.restore', { count: built.removed })}</Button> : null}
        </section>
      )}
    </Dialog>
  );
}
