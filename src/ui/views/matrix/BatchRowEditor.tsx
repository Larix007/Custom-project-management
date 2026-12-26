// R-SCH-128, R-SCH-130, R-SMX-94: one row of the review edited (Edit…): its
// status, its three dates, its lead time, the amount in the currency of its
// line, its comments. It opens on the dates as the creation will write them
// (Sch_Batch.DraftShownTexts): a start the engine showed is not a start typed. Apply keeps the values through Back and Next ("New (edited)");
// what is wrong is said by the review, on the row, as for any other draft.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { editedDates, type Draft, type DraftReview } from '../../../application/work/batch';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { useApp } from '../../shell/app-context';

export interface RowEditorProps {
  draft: Draft;
  /** The draft as the review reads it: its label and its resolved dates. */
  review?: DraftReview;
  statuses: readonly string[];
  /** The amount offered: the field of the item and its caption with the currency of this row. */
  amount?: { field: string; caption: string };
  onApply(patch: Partial<Pick<Draft, 'status' | 'start' | 'end' | 'leadTime' | 'completedOn' | 'comments' | 'extra'>>): void;
  onCancel(): void;
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export function BatchRowEditor({ draft, review, statuses, amount, onApply, onCancel }: RowEditorProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [typed, setTyped] = useState<Record<string, string>>({
    status: text(draft.status), start: review?.shown.start ?? text(draft.start), end: review?.shown.end ?? text(draft.end), leadTime: review?.shown.lead ?? text(draft.leadTime), completedOn: text(draft.completedOn),
    amount: amount ? text(draft.extra[amount.field]) : '', comments: text(draft.comments),
  });
  const set = (key: string) => (event: { currentTarget: { value: string } }) => setTyped({ ...typed, [key]: event.currentTarget.value });
  const monthFirst = app.formats().monthFirst;
  // A date that reads is kept as a date; one that does not is kept as typed: the review refuses it by name, nothing is dropped in silence.
  const dateOf = (key: string): unknown => (typed[key]!.trim() === '' ? null : parseDateEntry(typed[key]!, { monthFirst }) ?? typed[key]!.trim());
  const dates = (): Pick<Draft, 'start' | 'end' | 'leadTime'> => {
    const leadTime = typed.leadTime!.trim() === '' ? null : typed.leadTime!.trim();
    if (!review) return { start: dateOf('start'), end: dateOf('end'), leadTime };
    // The start counts as typed when it differs from what the editor showed; compared as texts, then read as a date.
    const kept = editedDates(review.shown, draft, { start: typed.start!.trim(), end: typed.end!.trim(), leadTime });
    return { start: kept.start === null ? null : dateOf('start'), end: kept.end === null ? null : dateOf('end'), leadTime: kept.leadTime };
  };
  const apply = (): void => onApply({
    status: typed.status!, ...dates(), completedOn: dateOf('completedOn'), comments: typed.comments!.trim() === '' ? null : typed.comments!,
    ...(amount ? { extra: { [amount.field]: typed.amount!.trim() === '' ? null : typed.amount!.trim() } } : {}),
  });
  const row = (key: string, caption: string, placeholder = ''): JSX.Element => (
    <label class="mx-mass__row"><span>{caption}</span>
      <input class="input" value={typed[key]} placeholder={placeholder} data-testid={`batch-edit-${key}`} onInput={set(key)} />
    </label>
  );
  return (
    <section class="mx-batch__editor" data-testid="batch-editor">
      <h3>{t('matrix.batch.editTitle', { label: review?.label ?? '' })}</h3>
      <label class="mx-mass__row"><span>{t('matrix.batch.status')}</span>
        <select class="input" value={typed.status} onChange={set('status')} data-testid="batch-edit-status">
          <option value="" />
          {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      {row('start', t('matrix.batch.start'), 'yyyy-mm-dd')}
      {row('end', t('matrix.batch.end'), 'yyyy-mm-dd')}
      {row('leadTime', t('matrix.batch.leadTime'))}
      {row('completedOn', t('matrix.batch.completedOn'), 'yyyy-mm-dd')}
      {amount ? row('amount', amount.caption) : null}
      <label class="mx-mass__row"><span>{t('matrix.batch.comments')}</span>
        <textarea class="input" rows={2} value={typed.comments} onInput={set('comments')} data-testid="batch-edit-comments" />
      </label>
      <p>
        <Button size="sm" variant="primary" onClick={apply} data-testid="batch-edit-apply">{t('matrix.batch.apply')}</Button>
        {' '}<Button size="sm" variant="ghost" onClick={onCancel}>{t('kit.cancel')}</Button>
      </p>
    </section>
  );
}
