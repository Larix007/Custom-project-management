// F-SCH-37, R-SCH-130: the review of a batch is a table like another (the
// shared grid: sorted, filtered, searched, copied, exported) - one row per
// draft, EVERY row listed: Result, the line, the stage, the type, the status
// and the dates as the creation will write them (Sch_Batch.ReviewRow: Start
// Date, Forecasted Completion, Deadline, Lead Time). Edit… and Remove stay
// on each row.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { MatrixModel } from '../../../application/matrix/model';
import type { DraftReview } from '../../../application/work/batch';
import { lineChain, lineOwnLabel, typeName } from '../../../domain/work/model';
import { clean } from '../../../domain/util/text';
import { Button } from '../../kit/Button';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';

export interface BatchReviewProps {
  model: MatrixModel;
  reviews: readonly DraftReview[];
  /** The word for a deadline that is missing (the item has no end). */
  missing: string;
  onEdit(key: string): void;
  onRemove(key: string): void;
}

export function BatchReview({ model, reviews, missing, onEdit, onRemove }: BatchReviewProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { work } = model.ctx;
  const columns = useMemo((): GridColumn<DraftReview>[] => {
    const item = work.reader.entityDef(work.options.item.entity);
    const fields = work.options.item.fields;
    const label = (key: string | undefined, fallback: string): string => item?.fields.find((field) => field.key === key)?.label ?? fallback;
    const types = work.options.types;
    const typeOf = (review: DraftReview) => (types ? work.reader.table(types.entity).get(review.draft.typeId) : undefined);
    const stageOf = (review: DraftReview): string => model.allTypes.find((type) => type.typeId === review.draft.typeId)?.stage?.name ?? '';
    // One column per level of the line: the project, then the line under it.
    const chain = (review: DraftReview) => lineChain(work, review.draft.line);
    const levels = [model.ctx.level];
    for (let parent = work.levels.find((level) => level.key === levels[0]!.parent); parent && levels.length < 8; parent = work.levels.find((level) => level.key === levels[0]!.parent)) levels.unshift(parent);
    const text = (id: string, title: string, width: number, value: (review: DraftReview) => string, more: Partial<GridColumn<DraftReview>> = {}): GridColumn<DraftReview> =>
      ({ id, title, kind: 'text', width, value, text: value, ...more });
    return [
      text('result', t('matrix.batch.col.result'), 130, (review) => t(`matrix.batch.verdict.${review.verdict}`)),
      ...levels.map((level) => text(`level:${level.key}`, work.reader.entityDef(level.entity)?.label ?? level.key, 150,
        (review) => { const hit = chain(review).find((step) => step.level.key === level.key); return hit ? lineOwnLabel(work, { level, id: hit.rec.id }) : ''; })),
      ...(work.options.stages ? [text('stage', work.reader.entityDef(work.options.stages.entity)?.label ?? '', 130, stageOf)] : []),
      text('type', types ? work.reader.entityDef(types.entity)?.label ?? '' : '', 220, (review) => typeName(work, typeOf(review)) || review.draft.typeId),
      text('status', label(fields.status, t('matrix.batch.status')), 120, (review) => clean(review.values?.[fields.status] ?? review.draft.status)),
      { id: 'start', title: label(fields.start, t('matrix.batch.start')), kind: 'date', width: 110, value: (review) => review.shown.start },
      { id: 'end', title: label(fields.end, t('matrix.batch.end')), kind: 'date', width: 110, value: (review) => review.shown.end },
      text('deadline', t('matrix.batch.col.deadline'), 110, (review) => review.shown.deadline ?? missing),
      text('lead', label(fields.leadTime, t('matrix.batch.leadTime')), 90, (review) => review.shown.lead, { align: 'right' }),
      text('why', t('matrix.batch.col.why'), 320, (review) => (review.problem ? app.say(review.problem) : '')),
    ];
  }, [model]);
  return (
    <DataGrid<DraftReview>
      testId="batch-review" label={t('matrix.batch.review')} columns={columns} rows={reviews} rowId={(review) => review.draft.key} selectable={false}
      embedded={{ maxRows: 9, status: true }} stateKey={`matrix.batch.${model.ctx.sheet.id}`} features={{ fill: false }}
      rowAttributes={(review) => ({ 'data-verdict': review.verdict })} rowClass={(review) => (review.verdict === 'refused' ? 'mx-batch__refused' : '')}
      onOpenRow={(review) => { if (review.verdict !== 'exists') onEdit(review.draft.key); }}
      rowActionsShown="always" rowActionsWidth={150}
      rowActions={(review) => (
        <>
          {review.verdict === 'exists' ? null : <Button size="sm" variant="ghost" onClick={() => onEdit(review.draft.key)} data-testid="batch-edit">{t('matrix.batch.edit')}</Button>}
          <Button size="sm" variant="ghost" onClick={() => onRemove(review.draft.key)} data-testid="batch-remove">{t('matrix.batch.remove')}</Button>
        </>
      )}
    />
  );
}
