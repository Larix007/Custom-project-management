// The agenda — "what do I start with?" (F-PLN-49..58): the open items late or
// within the weeks of the user, the overdue block first, then week by week,
// each item followed by its sub-items. A configured view on the shared grid:
// sort, filter, saved views and export come with it; it follows the data.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { agendaOptions, closeLineItem, lineRecordOf, readAgenda, saveComments, type AgendaLine, type CommentEdit } from '../../../application/agenda/agenda';
import { contextOf } from '../../../application/work/context';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { firstReason, menuLine } from '../../../application/commands';
import { cellUrgency, horizonDaysForWeeks, tryWeeksField } from '../../../domain/agenda/agenda';
import { bandLabel, displayLabel, flagText, infoLine } from '../../../domain/agenda/wording';
import { firstWeekday } from '../../../domain/personal/formats';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, type CellFormat, type GridColumn } from '../../kit/grid';
import { NumberInput } from '../../kit/inputs';
import { Segmented, Toggle } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import type { ViewProps } from '../../shell/plugins';
import { useGridViews } from '../records/GridViews';
import { agendaUi, meOf, servicesOf } from './state';

const COLUMN_IDS = ['band', 'label', 'due', 'startBy', 'next', 'status', 'flag', 'comments'] as const;

export function AgendaView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const services = servicesOf(app);
  const options = agendaOptions(ws);
  const packMenu: string[] = Array.isArray(view.options?.menu) ? (view.options.menu as string[]) : [];
  const subItems = contextOf(ws)?.options.subItems;
  // F-SCH-07: a command of the pack acts on the item of the line, named by its id (Tasks... of an activity).
  const itemEntity = contextOf(ws)?.options.item.entity;
  const packScope = (line: { projectId: string; itemId: string }) => ({ project: line.projectId, ...(itemEntity ? { args: { entity: itemEntity, ids: [line.itemId] } } : {}) });
  const [scope, setScope] = useState<'project' | 'all'>('project');
  const [mine, setMine] = useState(false);
  const [weeksText, setWeeksText] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  // The weeks of the bands start on the day the user chose (preference "first day of the week").
  const firstDay = firstWeekday(app.personal.prefs.weekStart());
  const agenda = readAgenda(services, { projectId: scope === 'project' ? projectId : undefined, mine: mine ? meOf(app) : undefined, firstWeekday: firstDay });
  const gridViews = useGridViews(`agenda:${view.id}`, COLUMN_IDS, (id) => t(`agenda.col.${id}`));
  const dateText = app.formats().date;
  const columns = useMemo((): GridColumn<AgendaLine>[] => {
    const statusList = (line: AgendaLine): string => ws.store.entityDef(line.entity)?.fields.find((field) => field.key === 'status')?.list ?? '';
    return [
      { id: 'band', title: t('agenda.col.band'), kind: 'text', width: 150, value: (line) => bandLabel(line.band, (key, params) => t(key, params as never)).replace(/^-- | --$/g, ''), pin: 'left' },
      { id: 'label', title: t('agenda.col.label'), kind: 'text', width: 340, value: (line) => displayLabel({ ...line, indent: 0 }, t as never), indent: (line) => line.indent, pin: 'left' },
      { id: 'due', title: t('agenda.col.due'), kind: 'date', width: 110, value: (line) => line.due },
      { id: 'startBy', title: t('agenda.col.startBy'), kind: 'date', width: 110, value: (line) => line.startBy },
      { id: 'next', title: t('agenda.col.next'), kind: 'date', width: 110, value: (line) => line.next },
      { id: 'status', title: t('agenda.col.status'), kind: 'text', width: 130, value: (line) => (line.status === undefined || line.status === null ? '' : ws.lists.label(statusList(line), line.status)) },
      { id: 'flag', title: t('agenda.col.flag'), kind: 'text', width: 200, value: (line) => flagText(line.flags, t as never) },
      {
        id: 'comments', title: t('agenda.col.comments'), kind: 'text', width: 320, value: (line) => line.comments,
        editable: options?.editComments !== false, parse: (typed) => ({ ok: true, value: typed }),
      },
    ];
  }, [t, ws, options?.editComments]);
  if (!options || !agenda) return <EmptyState icon="calendar" title={t('agenda.none')} />;

  const format = (line: AgendaLine, column: GridColumn<AgendaLine>): CellFormat | undefined => {
    if (column.id === 'due' || column.id === 'next') {
      // R-PLN-70: each date cell is coloured on its OWN value (Agd_View.ApplyDeadlineRules on both columns); an empty cell never is.
      const tone = cellUrgency(column.id === 'due' ? line.due : line.next, agenda.today, agenda.result.warningDays);
      return tone === 'overdue' ? { tone: 'bad', label: t('agenda.band.overdue') } : tone === 'near' ? { tone: 'warn' } : undefined;
    }
    if (column.id === 'label') return line.blocked ? { tone: 'bad', bold: line.indent === 0 } : line.indent === 0 ? { bold: true } : { tone: 'muted' };
    if (column.id === 'flag' && line.flags.length > 0) return { tone: 'warn' };
    return undefined;
  };
  const byId = new Map(agenda.lines.map((line) => [line.id, line]));
  const targetOf = (line: AgendaLine) => ({ target: { kind: line.indent === 0 ? 'item' as const : 'sub' as const, id: line.id }, label: displayLabel({ ...line, indent: 0 }, t as never), current: line.followUp });
  const setWeeks = (text: string): void => {
    const read = tryWeeksField(text, options.weeks);
    // C-PLN-57: a refused value leaves the field on the number in force (the page was not rebuilt on anything else).
    setWeeksText(null);
    if (!read.ok) { app.notifier.note(t('agenda.weeksProblem', { ...options.weeks }), { level: 'warning' }); return; }
    if (options.weeksSetting) {
      const written = ws.settings.set(options.weeksSetting, read.weeks);
      if (!written.ok) app.notifier.note(app.say(written.refusal), { level: 'warning' });
    }
  };
  const horizon = horizonDaysForWeeks(agenda.today, agenda.weeks, firstDay);
  const info = infoLine({ ...agenda.result, horizonDays: horizon }, dateText(agenda.today), t as never);
  let previousBand = '';
  const firstOfBand = new Set<string>();
  for (const line of agenda.lines) { if (line.band !== previousBand) firstOfBand.add(line.id); previousBand = line.band; }

  return (
    <div class="agenda" data-testid="agenda-view">
      <div class="agenda__bar" role="toolbar" aria-label={t('agenda.toolbar')}>
        <Segmented
          label={t('agenda.scope')} value={scope} onChange={(next) => setScope(next)}
          options={[{ value: 'project', label: t('agenda.scope.project') }, { value: 'all', label: t('agenda.scope.all') }]}
        />
        {options.mine ? <span data-testid="agenda-mine"><Toggle checked={mine} onChange={setMine} label={t('agenda.mine')} /></span> : null}
        <label class="agenda__weeks" title={t('agenda.weeksHelp')}>
          <span>{t('agenda.weeksLine', { weeks: '' }).trim()}</span>
          <NumberInput
            id="agenda-weeks" value={weeksText ?? String(agenda.weeks)} onInput={setWeeksText} label={t('agenda.weeks', { ...options.weeks })}
            onBlur={() => { if (weeksText !== null) setWeeks(weeksText); }}
            onKeyDown={(event) => { if (event.key === 'Enter' && weeksText !== null) setWeeks(weeksText); }}
          />
        </label>
        <Button
          size="sm" icon="calendar" data-testid="agenda-postpone-button"
          disabled={activeId !== null && byId.has(activeId) ? false : t('agenda.postpone.select')}
          onClick={() => { const line = activeId ? byId.get(activeId) : undefined; if (line) agendaUi.set({ ...agendaUi.get(), postpone: targetOf(line) }); }}
        >{t('agenda.postpone')}</Button>
        <span class="agenda__spacer" />
        {gridViews.switcher}
      </div>
      <p class="agenda__info" data-testid="agenda-info">{info}</p>
      <DataGrid<AgendaLine>
        testId="agenda-grid" label={view.label} columns={columns} rows={agenda.lines} rowId={(line) => line.id} today={agenda.today}
        viewState={gridViews.state} onViewStateChange={gridViews.onChange} format={format} emptyText={t('agenda.empty')}
        rowClass={(line) => `${firstOfBand.has(line.id) ? 'agenda__first' : ''}${line.band === 'overdue' ? ' agenda__late' : ''}${line.blocked ? ' agenda__blocked' : ''}`}
        onSelectionChange={(_ids, active) => {
          const line = active ? byId.get(active) : undefined;
          setActiveId(line ? line.id : null);
          agendaUi.set({ ...agendaUi.get(), selected: line ? targetOf(line) : undefined });
        }}
        onOpenRow={(line) => app.openRecord(line.entity, line.id, agenda.lines.filter((other) => other.entity === line.entity).map((other) => other.id))}
        // GRID-FEATURES-MISSING-IN-SOME-VIEWS: the agenda is a table like another - it is exported, and its menu ends with the gestures of the grid.
        onExport={(table, kind) => app.notifier.note(t('records.exported', { file: exportTable(app.env, table, kind, { csv: csvOptionsFor(ws.config.pack().locale) }) }))}
        menuItems={(target) => {
          // F-PLN-57: the entries of a line; what writes is greyed while the workspace is read-only.
          const line = target.rowIds[0] ? byId.get(target.rowIds[0]) : undefined;
          // F-PLN-58: a greyed entry says why (no line under the pointer, read-only workspace, an item of the project itself).
          const locked = ws.store.readOnly();
          const noLine: readonly [boolean, string] = [line === undefined, t('agenda.postpone.select')];
          const readOnly: readonly [boolean, string] = [locked.on, t('readOnly.banner', { reason: locked.reason ?? '' })];
          const reads = firstReason(noLine);
          const writes = firstReason(noLine, readOnly);
          return [
            menuLine('open', t('agenda.open'), reads),
            menuLine('postpone', t('agenda.postpone'), writes),
            ...(subItems ? [menuLine('addSub', t('agenda.addSub'), writes)] : []),
            menuLine('close', t('agenda.close'), writes),
            { kind: 'separator' },
            ...(options.scheduleView ? [menuLine('schedule', t('agenda.showInSchedule'), reads)] : []),
            // F-PLN-57: the line of the item (its PN Level), greyed for an item of the project itself.
            menuLine('line', t('agenda.openLine'), firstReason(noLine, [line !== undefined && lineRecordOf(services, line.itemId) === undefined, t('agenda.noLine')])),
            menuLine('project', t('agenda.openProject'), firstReason(noLine, [line?.projectId === '', t('agenda.noProject')])),
            // F-PLN-57: the commands the pack adds to this menu (Open Budget), on the project of the line.
            ...(line && line.projectId !== '' ? app.menu(packMenu, packScope(line)) : []),
            { kind: 'separator' },
            ...app.menu(GRID_MENU_IDS),
          ];
        }}
        onMenuRun={(id, target) => {
          if (id.startsWith('grid.')) return void app.run(id);
          const line = target.rowIds[0] ? byId.get(target.rowIds[0]) : undefined;
          if (!line) return;
          if (id === 'postpone') agendaUi.set({ ...agendaUi.get(), postpone: targetOf(line) });
          else if (id === 'open') app.openRecord(line.entity, line.id);
          else if (id === 'project') app.openRecord(app.projectEntity, line.projectId);
          else if (id === 'line') { const record = lineRecordOf(services, line.itemId); if (record) app.openRecord(record.entity, record.id); }
          else if (id === 'close') {
            const closed = closeLineItem(services, line.itemId, t('agenda.gesture.close', { item: line.label }));
            if (closed.ok) app.notifier.note(t('agenda.closed')); else void app.notifier.inform(app.say(closed.refusal), { level: 'warning' });
          }
          else if (id === 'addSub' && subItems) app.openCreate(subItems.entity, { [subItems.fields.parent]: subItems.maxDepth === 1 ? line.itemId : line.id }, [subItems.fields.parent]);
          else if (id === 'schedule' && options.scheduleView) {
            // F-PLN-56: the schedule of the item is shown with its cell selected (the sub-item's in the mode that shows them); without a matrix, the view named.
            const shown = { args: { item: line.itemId, ...(line.indent > 0 ? { sub: line.id } : {}) } };
            if (app.state('matrix.show', shown).enabled) void app.run('matrix.show', shown);
            else app.navigate({ page: 'project', projectId: line.projectId, viewId: options.scheduleView });
          }
          else if (packMenu.includes(id)) void app.run(id, packScope(line));
        }}
        onEdit={(batch) => {
          // R-PLN-76: the comment is the only cell of the agenda that is written; one gesture for the whole batch.
          const edits: CommentEdit[] = batch.edits.filter((edit) => edit.columnId === 'comments')
            .map((edit) => ({ kind: edit.row.indent === 0 ? 'item' : 'sub', id: edit.row.id, value: String(edit.value ?? ''), shown: edit.row.comments }));
          if (edits.length === 0) return;
          const done = saveComments(services, edits, t('agenda.gesture.comment'));
          if (!done.ok) return { refusals: edits.map((edit) => ({ rowId: edit.id, columnId: 'comments', reason: app.say(done.refusal) })) };
          const { written, gone, changed } = done.value;
          if (gone > 0) app.notifier.note(t('agenda.commentGone', { count: gone }), { level: 'warning' });
          if (changed > 0) app.notifier.note(t('agenda.commentChanged', { count: changed }), { level: 'warning' });
          if (written > 0 && gone + changed === 0 && batch.edits.length > 1) app.notifier.note(t('agenda.commentsSaved', { count: written }));
        }}
      />
    </div>
  );
}
