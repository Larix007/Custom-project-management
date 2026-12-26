// R-CFG-45: the list of a step that a feature derives from its records (`list.source`, asked by name from
// `plugins.listSources`): several lines for one record (the files imported for a project), on the shared grid,
// with New / All as the other lists. The line selected gives the commands of the step their record - and the
// part of it the line names (its file).
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DerivedRow } from '../../../application/plugins/plugins';
import { filteredEmptyText, newChosen } from '../../../domain/guide/lists';
import type { GuideStep } from '../../../domain/guide/model';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { Segmented } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { guideUi, type GuideUiState } from './state';

export function DerivedStepList({ step, ui }: { step: GuideStep; ui: GuideUiState }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const list = step.list;
  const def = list ? ws.store.entityDef(list.entity) : undefined;
  const derived = useMemo(() => (list?.source ? app.plugins.listSources.get(list.source)?.(app, list.sourceArgs ?? {}) : undefined), [list?.source, version, app.locale]);
  const columns = useMemo((): GridColumn<DerivedRow>[] => (derived?.columns ?? []).map((column, at) => ({
    id: column.id, title: column.title, kind: column.kind === 'date' ? 'text' : column.kind ?? 'text', width: column.width,
    value: (row) => row.cells[at] ?? '', text: (row) => row.cells[at] ?? '',
  })), [derived]);
  if (!list || !def || !derived) return null;
  const known = new Set(ui.baseline[list.entity] ?? []);
  const fresh = derived.rows.filter((row) => !known.has(row.record.id));
  const onlyNew = newChosen(ui.filter, fresh.length);
  const rows = onlyNew ? fresh : derived.rows;
  const nouns = { one: list.noun ?? def.label, many: list.nounPlural ?? def.labelPlural ?? def.label };
  const select = (ids: string[], active: string | null): void => {
    const picked = derived.rows.filter((row) => ids.includes(row.id));
    const line = derived.rows.find((row) => row.id === active) ?? picked[0];
    const records = [...new Set((line ? [line, ...picked] : picked).map((row) => row.record.id))];
    app.ui.set({ selection: records.length > 0 ? { entity: list.entity, ids: line ? [line.record.id] : records } : null });
    const next = line ? { step: step.id, id: line.id, part: line.part } : undefined;
    if (next?.id !== ui.line?.id || next?.part !== ui.line?.part || next?.step !== ui.line?.step) guideUi.set({ line: next });
  };
  return (
    <section class="guide__list" data-testid="guide-list">
      <Segmented
        label={t('guide.list.filter')} value={onlyNew ? 'new' : 'all'} onChange={(value) => guideUi.set({ filter: value })}
        options={[{ value: 'new', label: t('guide.list.new', { count: fresh.length }) }, { value: 'all', label: t('guide.list.all', { count: derived.rows.length }) }]}
      />
      {rows.length === 0
        ? <p class="guide__empty" data-testid="guide-empty">{filteredEmptyText(derived.rows.length, onlyNew, '', list.empty ?? t('guide.list.empty'), nouns, t)}</p>
        : (
          <DataGrid<DerivedRow>
            key={`${step.id}.${onlyNew}`} columns={columns} rows={rows} rowId={(row) => row.id} label={step.title} testId="guide-derived"
            embedded={{ maxRows: 9, status: true }} activeRowId={ui.line?.step === step.id ? ui.line.id : undefined} onSelectionChange={select}
          />
        )}
    </section>
  );
}
