// F-SCH-36: the types of step 2 of the batch creation - every active type of
// the level, a filter on the stage ("<All Stages>"), a Search box, what each
// type gives a new item (its default status, its lead time) and on how many
// of the chosen lines it already is (C-SCH-43). "New type…" creates a type in
// its own form without leaving the batch: it comes back ticked.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { batchStages, filterBatchTypes, NO_STAGE, type BatchType } from '../../../application/matrix/batch';
import type { MatrixContext } from '../../../application/matrix/context';
import { Button } from '../../kit/Button';
import { useApp } from '../../shell/app-context';

export interface BatchTypesProps {
  ctx: MatrixContext;
  types: readonly BatchType[];
  ticked: readonly string[];
  /** How many lines are chosen, and on how many of them a type already is. */
  lines: number;
  alreadyOn(typeId: string): number;
  onChange(ticked: string[]): void;
  /** Opens the form of a new type; a reason when none can be created. */
  onNew(): void;
  newOff: string | false;
}

export function BatchTypes({ ctx, types, ticked, lines, alreadyOn, onChange, onNew, newOff }: BatchTypesProps): JSX.Element {
  const { t } = useApp();
  const [stage, setStage] = useState('');
  const [search, setSearch] = useState('');
  const { stages, none } = useMemo(() => batchStages(ctx, types), [ctx, types]);
  // A stage that has no type left keeps nothing hidden.
  const chosen = stage === NO_STAGE ? (none ? stage : '') : stages.some((candidate) => candidate.id === stage) ? stage : '';
  const shown = useMemo(() => filterBatchTypes(types, chosen, search), [types, chosen, search]);
  return (
    <>
      <div class="mx-batch__filters">
        {stages.length + (none ? 1 : 0) > 1 ? (
          <label>{ctx.work.reader.entityDef(ctx.work.options.stages?.entity ?? '')?.label ?? ''}{' '}
            <select class="input" value={chosen} onChange={(event) => setStage(event.currentTarget.value)} data-testid="batch-stage">
              <option value="">{t('matrix.batch.allStages')}</option>
              {stages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              {none ? <option value={NO_STAGE}>{t('matrix.type.noStage')}</option> : null}
            </select>
          </label>
        ) : null}
        <input
          class="input" type="search" value={search} placeholder={t('matrix.batch.search')} title={t('matrix.batch.typeSearchHelp')} aria-label={t('matrix.batch.typeSearch')} data-testid="batch-type-search"
          onInput={(event) => setSearch(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === 'Escape' && search !== '') { event.stopPropagation(); setSearch(''); } }}
        />
        <Button size="sm" disabled={newOff} title={t('matrix.batch.newTypeHelp')} onClick={onNew} data-testid="batch-new-type">{t('matrix.batch.newType')}</Button>
      </div>
      <div class="mx-chooser__list" data-testid="batch-types">
        {shown.length === 0 ? <p class="muted" data-testid="batch-no-type">{search.trim() === '' ? t('matrix.batch.noType') : t('matrix.batch.noMatch', { search: search.trim() })}</p> : null}
        {shown.map((type) => {
          const on = alreadyOn(type.id);
          const gives = [type.status, type.lead === '' ? '' : t('matrix.batch.typeLead', { days: type.lead })].filter((part) => part !== '').join(', ');
          return (
            <label key={type.id} class="mx-batch__type">
              <input type="checkbox" checked={ticked.includes(type.id)} data-type={type.id} onChange={(event) => onChange(event.currentTarget.checked ? [...ticked, type.id] : ticked.filter((other) => other !== type.id))} />
              {' '}{type.stageName !== '' ? `${type.stageName} - ` : ''}{type.name}
              {gives !== '' ? <span class="muted"> - {gives}</span> : null}
              {on > 0 ? <span class="muted"> ({on === lines ? t('matrix.batch.onAll') : t('matrix.batch.onSome', { count: on, total: lines })})</span> : null}
            </label>
          );
        })}
      </div>
    </>
  );
}
