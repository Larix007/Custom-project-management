// The derived checkpoints of the projects (Tracker "Milestones", F-PLN-37..47):
// one row per checkpoint and line, its state computed at each reading from
// the items required — never stored, never refreshed by hand. A configured
// view on the shared grid: the pack names the columns and the Show choices.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { firstReason, menuLine } from '../../../application/commands';
import { addMissing, addMissingText, creatableTypes, detailText, missingWithTemplate, readDerived, type CheckpointRow } from '../../../application/checkpoints/derived';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { contextOf } from '../../../application/work/context';
import { filterRows, showCount, showOf, toggledShow } from '../../../domain/checkpoints/filters';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, type CellFormat, type GridColumn } from '../../kit/grid';
import { Segmented } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import type { ViewProps } from '../../shell/plugins';
import { useGridViews } from '../records/GridViews';
import { checkpointUi, servicesOf, warn } from './state';

const TONE: Record<string, string> = { late: 'bad', soon: 'warn', undated: 'warn', done: 'good', none: 'muted', open: 'info' };
const COUNTER_TONE: Record<string, string> = { LATE: 'bad', SOON: 'warn', MISSING: 'warn', UNJUSTIFIED: 'warn', DONE: 'good' };

export function MilestonesView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const services = servicesOf(app);
  const lineEntity = (row: CheckpointRow): string | undefined => (row.lineId === '' ? undefined : contextOf(ws)?.levels.find((level) => level.key === row.lineLevel)?.entity);
  const derived = readDerived(services);
  const [scope, setScope] = useState<'project' | 'all'>('project');
  const [localShow, setLocalShow] = useState('');
  const options = derived?.options;
  const packMenu: string[] = Array.isArray(view.options?.menu) ? (view.options.menu as string[]) : [];
  const gridViews = useGridViews(`checkpoints:${view.id}`, options?.columns ?? [], (id) => t(`checkpoints.col.${id}`));
  const dateText = app.formats().date;
  const columns = useMemo((): GridColumn<CheckpointRow>[] => {
    const all: Record<string, GridColumn<CheckpointRow>> = {
      project: { id: 'project', title: t('checkpoints.col.project'), kind: 'text', width: 130, value: (row) => row.project, pin: 'left' },
      name: { id: 'name', title: t('checkpoints.col.name'), kind: 'text', width: 200, value: (row) => row.def.name, pin: 'left' },
      line: { id: 'line', title: t('checkpoints.col.line'), kind: 'text', width: 150, value: (row) => row.line },
      date: { id: 'date', title: t('checkpoints.col.date'), kind: 'date', width: 110, value: (row) => row.date },
      state: { id: 'state', title: t('checkpoints.col.state'), kind: 'text', width: 150, value: (row) => t(`checkpoints.state.${row.state}`) },
      closed: { id: 'closed', title: t('checkpoints.col.closed'), kind: 'text', width: 120, align: 'right', value: (row) => `${row.closedCount} / ${row.total}` },
      missing: { id: 'missing', title: t('checkpoints.col.missing'), kind: 'integer', width: 90, value: (row) => row.missing.length },
      missingTypes: { id: 'missingTypes', title: t('checkpoints.col.missingTypes'), kind: 'text', width: 260, value: (row) => row.missing.join('; ') },
      unjustified: { id: 'unjustified', title: t('checkpoints.col.unjustified'), kind: 'integer', width: 110, value: (row) => row.unjustified.length },
      daysLate: { id: 'daysLate', title: t('checkpoints.col.daysLate'), kind: 'integer', width: 90, value: (row) => (row.state === 'late' ? row.daysLate : null) },
    };
    return (options?.columns ?? []).map((id) => all[id]).filter((column): column is GridColumn<CheckpointRow> => column !== undefined);
  }, [t, options?.columns]);
  if (!derived || !options) return <EmptyState icon="list" title={t('checkpoints.empty')} />;

  // C-PLN-51, C-DAT-46: the Show choice is kept for the user when the pack names a setting for it (MilestoneShow).
  const stored = options.showSetting ? ws.settings.get(options.showSetting) : localShow;
  const show = showOf(options.shows, stored);
  const setShow = (code: string): void => {
    const next = toggledShow(options.shows, show.code, code);
    if (!options.showSetting) { setLocalShow(next); return; }
    const written = ws.settings.set(options.showSetting, next);
    if (!written.ok) warn(app, written.refusal);
  };
  const inScope = scope === 'project' ? derived.rows.filter((row) => row.projectId === projectId) : derived.rows;
  const rows = filterRows(inScope, show, '');
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const projectName = scope === 'all' ? t('checkpoints.project.all') : inScope[0]?.project ?? t('checkpoints.project.this');
  const format = (row: CheckpointRow, column: GridColumn<CheckpointRow>): CellFormat | undefined => {
    if (column.id === 'state') return { tone: TONE[row.state], label: t(`checkpoints.state.${row.state}`), bold: row.state === 'late' };
    if (column.id === 'date' && row.state === 'late') return { tone: 'bad' };
    if ((column.id === 'missing' || column.id === 'missingTypes') && row.missing.length > 0) return { tone: 'warn' };
    if (column.id === 'unjustified' && row.unjustified.length > 0) return { tone: 'warn' };
    return undefined;
  };
  const add = async (row: CheckpointRow): Promise<void> => {
    const count = creatableTypes(services, row).length;
    if (count > 0 && !(await app.notifier.confirm(t('checkpoints.addMissing.question', { count, name: row.def.name }), { title: t('checkpoints.addMissing').replace(/[.…]+$/, '') }))) return;
    const done = addMissing(services, row.key, t('checkpoints.gesture.addMissing'));
    if (!done.ok) { warn(app, done.refusal); return; }
    if (done.value.refused.length > 0) void app.notifier.report(t('checkpoints.addMissing').replace(/[.…]+$/, ''), addMissingText(services, done.value));
    else app.notifier.note(addMissingText(services, done.value));
  };
  // F-PLN-43: the report of a checkpoint; after OK, what it misses and can be created here is offered.
  const detail = async (row: CheckpointRow): Promise<void> => {
    await app.notifier.report(t('checkpoints.detail'), detailText(services, { ...row, date: row.date ? (dateText(row.date) as typeof row.date) : row.date }));
    if (!ws.store.readOnly().on && creatableTypes(services, row).length > 0) await add(row);
  };
  const check = (row: CheckpointRow | undefined): void => {
    const done = missingWithTemplate(services, row?.projectId ?? projectId);
    if (!done.ok) { warn(app, done.refusal); return; }
    void app.notifier.inform(done.value.text, { title: t('checkpoints.check.title') });
  };

  return (
    <div class="checkpoints" data-testid="checkpoints-view">
      <div class="checkpoints__bar" role="toolbar" aria-label={t('checkpoints.show')}>
        <Segmented
          label={t('checkpoints.project')} value={scope} onChange={(next) => setScope(next)}
          options={[{ value: 'project', label: t('checkpoints.project.this') }, { value: 'all', label: t('checkpoints.project.all') }]}
        />
        <div class="checkpoints__counters" data-testid="checkpoints-counters">
          {options.shows.slice(1).map((choice) => (
            <button
              key={choice.code} type="button" aria-pressed={show.code === choice.code ? 'true' : 'false'} data-testid={`checkpoints-show-${choice.code}`}
              class={`checkpoints__counter checkpoints__counter--${COUNTER_TONE[choice.code] ?? 'info'}${show.code === choice.code ? ' checkpoints__counter--on' : ''}`}
              onClick={() => setShow(choice.code)}
            >
              <span class="checkpoints__count">{showCount(choice, inScope)}</span>
              <span>{t(`checkpoints.counter.${choice.code}`)}</span>
            </button>
          ))}
        </div>
        <span class="checkpoints__spacer" />
        <Button size="sm" icon="check" onClick={() => check(undefined)} data-testid="checkpoints-check">{t('checkpoints.check')}</Button>
        {ws.store.readOnly().on ? null : <Button size="sm" icon="settings" onClick={() => checkpointUi.set({ templates: true })} data-testid="checkpoints-templates">{t('checkpoints.templates')}</Button>}
        {gridViews.switcher}
      </div>
      <p class="checkpoints__info" data-testid="checkpoints-info">
        {t('checkpoints.filterLine', { show: t(`checkpoints.show.${show.code}`), project: projectName, shown: rows.length, total: inScope.length })}
        {'  ·  '}{t('checkpoints.readOnly')}
      </p>
      <DataGrid<CheckpointRow>
        testId="checkpoints-grid" label={view.label} columns={columns} rows={rows} rowId={(row) => row.key} today={derived.today}
        viewState={gridViews.state} onViewStateChange={gridViews.onChange} format={format}
        emptyText={inScope.length === 0 ? t('checkpoints.empty') : t('checkpoints.emptyFiltered')}
        onOpenRow={(row) => void detail(row)}
        // GRID-FEATURES-MISSING-IN-SOME-VIEWS: the report is a table like another - it is exported, and its menu ends with the gestures of the grid.
        onExport={(table, kind) => app.notifier.note(t('records.exported', { file: exportTable(app.env, table, kind, { csv: csvOptionsFor(ws.config.pack().locale) }) }))}
        menuItems={(target) => {
          const row = target.rowIds[0] ? byKey.get(target.rowIds[0]) : undefined;
          // F-PLN-58: a greyed entry says why (no row, read-only workspace, nothing missing, nothing creatable here, a checkpoint of the project itself).
          const locked = ws.store.readOnly();
          const noRow: readonly [boolean, string] = [row === undefined, app.say({ code: 'CHECKPOINT_SELECT_PROJECT', message: '' })];
          const reads = firstReason(noRow);
          const named = { name: row?.def.name ?? '' };
          const canAdd = firstReason(
            noRow, [locked.on, t('readOnly.banner', { reason: locked.reason ?? '' })],
            [row !== undefined && row.missing.length === 0, app.say({ code: 'CHECKPOINT_NOTHING_MISSING', message: '', params: named })],
            [row !== undefined && creatableTypes(services, row).length === 0, app.say({ code: 'CHECKPOINT_NOT_CREATABLE', message: '', params: named })],
          );
          return [
            menuLine('detail', t('checkpoints.detail'), reads),
            menuLine('add', t('checkpoints.addMissing'), canAdd),
            menuLine('check', t('checkpoints.check'), reads),
            { kind: 'separator' },
            // F-PLN-47: the records of the row; the line is greyed on a checkpoint of the project itself.
            menuLine('line', t('checkpoints.openLine'), firstReason(noRow, [row !== undefined && lineEntity(row) === undefined, t('checkpoints.noLine')])),
            menuLine('project', t('checkpoints.openProject'), reads),
            // F-PLN-47: the commands the pack adds to this menu (Open Budget), on the project of the row.
            ...(row ? app.menu(packMenu, { project: row.projectId }) : []),
            { kind: 'separator' },
            ...app.menu(GRID_MENU_IDS),
          ];
        }}
        onMenuRun={(id, target) => {
          if (id.startsWith('grid.')) return void app.run(id);
          const row = target.rowIds[0] ? byKey.get(target.rowIds[0]) : undefined;
          if (!row) return;
          if (id === 'detail') void detail(row);
          else if (id === 'add') void add(row);
          else if (id === 'check') check(row);
          else if (id === 'project') app.openRecord(app.projectEntity, row.projectId);
          else if (id === 'line') { const entity = lineEntity(row); if (entity) app.openRecord(entity, row.lineId); }
          else if (packMenu.includes(id)) void app.run(id, { project: row.projectId });
        }}
      />
    </div>
  );
}
