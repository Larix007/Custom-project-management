// The batch creation of items from a matrix (F-SMX-33; the wizard of the
// original): types x lines, a status and an end date in common, the review
// of what would be created, then ONE gesture. The checks are those of the
// work engine (reviewDrafts / createBatch): nothing is decided here.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { MatrixModel } from '../../../application/matrix/model';
import { buildDraft, createBatch, reviewDrafts, sortedReview } from '../../../application/work/batch';
import { batchSummary } from '../../../domain/matrix/batch';
import { isToCreate } from '../../../domain/work/batch';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';

export interface BatchProps {
  model: MatrixModel;
  /** The lines the items are created on (the rows selected, or every row shown). */
  rowIds: readonly string[];
  /** The type ticked at opening (the column the menu was opened on). */
  typeId?: string;
  onClose(): void;
}

export function BatchDialog({ model, rowIds, typeId, onClose }: BatchProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { work, level, services } = model.ctx;
  const [types, setTypes] = useState<string[]>(typeId ? [typeId] : []);
  const [status, setStatus] = useState('');
  const [end, setEnd] = useState('');
  const statuses = work.lists.offered(work.options.statusList).map((value) => value.value);
  const date = end.trim() === '' ? null : parseDateEntry(end, { monthFirst: app.formats().monthFirst });

  const reviews = useMemo(() => {
    const table = work.options.types ? work.reader.table(work.options.types.entity) : undefined;
    const drafts = rowIds.flatMap((rowId) => types.map((id) => table?.get(id)).filter((type) => type !== undefined)
      .map((type) => buildDraft(work, { level, id: rowId }, type, { status: status === '' ? undefined : status, end: date ?? (end.trim() === '' ? null : end) })));
    return { drafts, list: sortedReview(reviewDrafts(services, drafts)) };
  }, [types.join('|'), rowIds.join('|'), status, end]);
  const toCreate = reviews.list.filter((review) => isToCreate(review.verdict)).length;
  const refused = reviews.list.some((review) => review.verdict === 'refused');
  // R-SMX-94: the sentence that sums the batch up, in the nouns of the pack.
  const summary = batchSummary(
    { lines: rowIds.length, types: types.length, exists: reviews.list.filter((review) => review.verdict === 'exists').length, refused: reviews.list.filter((review) => review.verdict === 'refused').length },
    {
      line: t('matrix.batch.nouns.line'), type: t('matrix.batch.nouns.type'), item: t('matrix.batch.nouns.item'), noLine: t('matrix.batch.sum.noLine'), noType: t('matrix.batch.sum.noType'),
      total: t('matrix.batch.sum.total'), existsOne: t('matrix.batch.sum.existsOne'), exists: t('matrix.batch.sum.exists'), refused: t('matrix.batch.sum.refused'),
    },
  );

  const create = (): void => {
    const done = createBatch(services, reviews.drafts);
    if (!done.ok) return void app.notifier.inform(app.say(done.refusal), { title: t('matrix.batch.title'), level: 'warning' });
    onClose();
    app.notifier.note(t('matrix.batch.done', { count: done.value.created.length, skipped: done.value.skipped }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };

  return (
    <Dialog
      title={t('matrix.batch.title')} onClose={onClose} wide testId="matrix-batch"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('kit.cancel')}</Button>
        <Button variant="primary" disabled={toCreate === 0 || refused ? t('matrix.batch.none') : false} onClick={create} data-testid="batch-create">{t('matrix.batch.create', { count: toCreate })}</Button>
      </>}
    >
      <div class="mx-batch">
        <section>
          <h3>{t('matrix.batch.types')}</h3>
          <div class="mx-chooser__list" data-testid="batch-types">
            {model.allTypes.map((type) => (
              <label key={type.typeId} class="mx-batch__type">
                <input type="checkbox" checked={types.includes(type.typeId)} data-type={type.typeId} onChange={(event) => setTypes(event.currentTarget.checked ? [...types, type.typeId] : types.filter((id) => id !== type.typeId))} />
                {' '}{type.stage ? `${type.stage.name} - ` : ''}{type.name}
              </label>
            ))}
          </div>
        </section>
        <section>
          <h3>{t('matrix.batch.lines', { count: rowIds.length })}</h3>
          <label class="mx-mass__row"><span>{t('matrix.batch.status')}</span>
            <select class="input" value={status} onChange={(event) => setStatus(event.currentTarget.value)}>
              <option value="" />
              {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label class="mx-mass__row"><span>{t('matrix.batch.end')}</span>
            <input class="input" value={end} placeholder="yyyy-mm-dd" aria-invalid={end.trim() !== '' && !date} onInput={(event) => setEnd(event.currentTarget.value)} />
          </label>
          <h3>{t('matrix.batch.review')}</h3>
          <p class="mx-help" data-testid="batch-summary">{summary}</p>
          <ul class="mx-batch__review" data-testid="batch-review">
            {reviews.list.slice(0, 200).map((review) => (
              <li key={review.draft.key} data-verdict={review.verdict}>
                {review.label} — {t(`matrix.batch.verdict.${review.verdict}`)}
                {review.problem ? `: ${app.say(review.problem)}` : ''}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Dialog>
  );
}
