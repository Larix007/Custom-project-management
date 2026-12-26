// The Gantt chart of a project, or of every project (F-PLN-23..36): the rows
// the pack's levels give (project, line, stage, item, sub-item) in the shared
// grid on the left (sort, filters, column chooser, saved views), their bars on
// a time axis on the right. It redraws by itself when the data changes
// (F-PLN-24: no Refresh). What it shows is the state of the view (zoom,
// levels, folded rows, columns, filters), else the settings of the user, else
// the defaults of the pack. Dates change by dragging, through the use cases.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ganttOptions } from '../../../application/gantt/context';
import { canLink, linkItems, planDrag, type DragKind, type DragPlan } from '../../../application/gantt/edits';
import { buildGantt } from '../../../application/gantt/model';
import { loadGanttSettings, saveGanttSettings } from '../../../application/gantt/settings';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { fitZoom, SCALE_ZOOM, clampZoom, type Scale } from '../../../domain/gantt/axis';
import { firstWeekday } from '../../../domain/personal/formats';
import { keysOf } from '../../../domain/gantt/settings';
import { effective, readGanttState, writeGanttState, type GanttState } from '../../../domain/gantt/settings';
import { onDarkScreen } from '../../../domain/gantt/options';
import { unfolded, type GanttRow } from '../../../domain/gantt/rows';
import { DataGrid, ROW_HEIGHTS, type GridDisplay, type GridViewState } from '../../kit/grid';
import { ContextMenu } from '../../kit/Menu';
import { usePrintSheet } from '../../kit/print-sheet';
import { EmptyState } from '../../kit/EmptyState';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import { useGridViews } from '../records/GridViews';
import { ALL_COLUMNS, ganttColumns } from './columns';
import { BaselineDialog, DragDialog, SettingsDialog, type SettingsValues } from './dialogs';
import { chartSheet, exportChart, tooltipOf } from './export';
import { openRow, rowMenu, type RowMenu } from './menus';
import { OptionsDialog } from './OptionsDialog';
import { ganttHub, servicesOf, type ChartApi } from './state';
import { Timeline, type TimelineApi } from './Timeline';
import { Toolbar } from './Toolbar';

type Open =
  | { kind: 'settings' } | { kind: 'options' } | { kind: 'baseline'; projectId: string } | { kind: 'drag'; plan: DragPlan }
  | { kind: 'menu'; at: { x: number; y: number }; menu: RowMenu };

const NO_DISPLAY: GridDisplay = { rowIds: [], rowHeight: ROW_HEIGHTS.normal, headerHeight: 34 };

/** The rows are a tree (project, line, item, sub-item): a sort or a filter of a column keeps it, the bars follow. */
const GANTT_OUTLINE = { depth: (row: GanttRow): number => row.depth };

export function GanttView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const version = useDataVersion();
  const services = servicesOf(app);
  const options = ganttOptions(services);
  const gridViews = useGridViews(`gantt:${view.id}`, ALL_COLUMNS, (id) => t(`gantt.col.${id}`));
  const state = readGanttState(gridViews.state.extra?.gantt);
  const settings = useMemo(() => loadGanttSettings(services), [version]);
  const eff = effective(state, settings);
  const latest = useRef({ grid: gridViews.state, state });
  latest.current = { grid: gridViews.state, state };
  const setState = (patch: Partial<GanttState>): void => {
    const next = { ...latest.current.state, ...patch };
    latest.current.state = next;
    const grid = latest.current.grid;
    const { gantt: _gantt, ...others } = grid.extra ?? {};
    const kept = writeGanttState(next);
    const extra = { ...others, ...(Object.keys(kept).length > 0 ? { gantt: kept } : {}) };
    const { extra: _extra, ...rest } = grid;
    gridViews.onChange(Object.keys(extra).length > 0 ? { ...rest, extra } : rest);
  };
  // The grid never groups nor freezes rows here: the rows of the drawing follow those of the table one for one.
  const gridState = useMemo<GridViewState>(() => ({ ...gridViews.state, groupBy: [], frozenRows: 0 }), [gridViews.state]);

  const levelKey = keysOf(eff.levels).join('|');
  const model = useMemo(
    () => buildGantt(services, { projectId: eff.all ? undefined : projectId, levels: eff.levels, showClosed: eff.showClosed, critical: eff.critical, links: eff.links }),
    [version, projectId, eff.all, levelKey, eff.showClosed, eff.critical, eff.links, app.locale],
  );
  const collapsed = useMemo(() => new Set(state.collapsed), [state.collapsed.join('\n')]);
  const rows = useMemo(() => unfolded(model.rows, collapsed), [model, collapsed]);
  const byId = useMemo(() => new Map(model.rows.map((row) => [row.id, row])), [model]);
  const fold = (rowId: string): void => setState({ collapsed: collapsed.has(rowId) ? state.collapsed.filter((id) => id !== rowId) : [...state.collapsed, rowId] });
  const columns = useMemo(() => ganttColumns(app, model, { collapsed, onFold: fold, full: state.table }), [model, collapsed, state.table, app.locale]);

  const [display, setDisplay] = useState<GridDisplay>(NO_DISPLAY);
  // The same rows at the same heights are the same display: nothing is drawn again.
  const follow = (next: GridDisplay): void => setDisplay((current) => (
    current.rowHeight === next.rowHeight && current.headerHeight === next.headerHeight && current.rowIds.length === next.rowIds.length
      && current.rowIds.every((id, index) => id === next.rowIds[index]) ? current : next
  ));
  const [top, setTop] = useState(0);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);
  const panes = useRef<HTMLDivElement>(null);
  // The chart is drawn on the surface of the theme: a dark one asks for lighter lines and texts.
  const dark = useUi((state) => state.theme) === 'dark';
  const colors = useMemo(() => (dark ? onDarkScreen(model.options.colors) : model.options.colors), [dark, model.options.colors]);
  const timeline = useRef<TimelineApi | null>(null);
  const gridMenu = useRef<RowMenu | null>(null);
  const scroller = (): HTMLElement | null => panes.current?.querySelector('.grid__scroll') ?? null;
  const shown = useMemo(() => display.rowIds.map((id) => (id === null ? null : byId.get(id) ?? null)), [display, byId]);

  // The rows of the drawing scroll with those of the table, and start where its rows start.
  useLayoutEffect(() => {
    const element = scroller();
    const host = panes.current;
    if (!element || !host) return undefined;
    const read = (): void => {
      setTop(element.scrollTop);
      setOffset(Math.max(0, Math.round(element.getBoundingClientRect().top - host.getBoundingClientRect().top)));
    };
    read();
    element.addEventListener('scroll', read, { passive: true });
    const observer = new ResizeObserver(read);
    observer.observe(host);
    return () => { element.removeEventListener('scroll', read); observer.disconnect(); };
  }, [state.table, model.rows.length === 0]);

  const span = model.extent ?? { start: model.today, end: model.today };
  const first = Math.min(span.start, model.today);
  const end = Math.max(span.end, model.today);
  const pad = Math.max(30, Math.ceil(600 / eff.zoom));
  const months = useMemo(() => Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat(app.locale, { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2021, month, 1)))), [app.locale]);
  const setZoom = (zoom: number): void => setState({ zoom: clampZoom(zoom) });
  const fit = (): void => {
    const width = timeline.current?.width() ?? 800;
    setZoom(fitZoom(first, end, width - 24));
    requestAnimationFrame(() => timeline.current?.scrollToDay(first, 0.01));
  };
  const scope = (all: boolean, target?: string): void => {
    // F-PLN-26: kept in the setting the pack names (one gesture), and by the view.
    const saved = saveGanttSettings(services, all ? { all: true } : { all: false, projectId: target ?? projectId }, t('gantt.gesture.settings'));
    if (!saved.ok) { app.notifier.note(app.say(saved.refusal), { level: 'warning' }); return; }
    setState({ all });
    if (!all && target && target !== projectId) app.navigate({ page: 'project', projectId: target, viewId: view.id });
  };
  const saveSettings = (values: SettingsValues): void => {
    // F-PLN-25: the settings the pack names are written in ONE gesture; the view keeps the same choices.
    const saved = saveGanttSettings(services, { all: values.all, projectId, scale: values.scale, showClosed: values.showClosed, levels: values.levels, critical: values.critical }, t('gantt.gesture.settings'));
    if (!saved.ok) { void app.notifier.inform(app.say(saved.refusal), { title: t('gantt.settings.title'), level: 'warning' }); return; }
    setState({
      all: values.all, showClosed: values.showClosed, critical: values.critical, links: values.links, floats: values.floats,
      levels: keysOf({ ...values.levels, subItems: values.levels.subItems && values.levels.item }),
      ...(values.scale !== eff.scale ? { zoom: SCALE_ZOOM[values.scale] } : {}),
    });
    setOpen(null);
  };
  const exported = (): Parameters<typeof exportChart>[1] => ({ model, rows: shown.filter((row): row is GanttRow => row !== null), scale: eff.scale, zoom: eff.zoom, floats: eff.floats, links: eff.links, months, first: first - 7, last: end + 7, name: view.label });
  const paper = usePrintSheet(() => chartSheet(app, exported()), 'gantt-printing');
  const exportAs = (format: 'svg' | 'png' | 'print'): void => {
    if (format !== 'print') return void exportChart(app, exported(), format);
    const { host } = app.env;
    if (host) paper.print(() => host.print());
    else app.notifier.note(t('maintenance.print.none'), { level: 'warning' });
  };
  const api: ChartApi = {
    openSettings: () => setOpen({ kind: 'settings' }), openOptions: () => setOpen({ kind: 'options' }), openBaseline: () => setOpen({ kind: 'baseline', projectId }),
    exportAs, zoomBy: (factor) => setZoom(eff.zoom * factor), fit, today: () => timeline.current?.scrollToDay(model.today), scope: (all) => scope(all),
  };
  const hub = useRef(api);
  hub.current = api;
  useEffect(() => {
    const proxy: ChartApi = {
      openSettings: () => hub.current.openSettings(), openOptions: () => hub.current.openOptions(), openBaseline: () => hub.current.openBaseline(),
      exportAs: (format) => hub.current.exportAs(format), zoomBy: (factor) => hub.current.zoomBy(factor), fit: () => hub.current.fit(),
      today: () => hub.current.today(), scope: (all) => hub.current.scope(all),
    };
    ganttHub.set(proxy);
    return () => ganttHub.release(proxy);
  }, []);

  const locked = app.ws.store.readOnly().on;
  const canMove = (row: GanttRow): boolean => !locked && row.level === 'item' && !row.closed && row.kind !== 'none';
  const drag = (row: GanttRow, kind: DragKind, days: number): void => {
    if (!row.itemId) return;
    const plan = planDrag(services, row.itemId, kind, days);
    if (!plan.ok) { app.notifier.note(app.say(plan.refusal), { level: 'warning' }); return; }
    setOpen({ kind: 'drag', plan: plan.value });
  };
  const link = (from: GanttRow, to: GanttRow): void => {
    if (!from.itemId || !to.itemId) return;
    const done = linkItems(services, from.itemId, to.itemId, t('gantt.gesture.link', { item: to.label }));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(t('gantt.link.done', { from: from.label, to: to.label }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const host = { projectId, all: eff.all, scope, openSettings: api.openSettings, openBaseline: (id: string) => setOpen({ kind: 'baseline', projectId: id }) };
  const menuAt = (row: GanttRow | null, at: { x: number; y: number }): void => setOpen({ kind: 'menu', at, menu: rowMenu(app, model, row, host) });
  const projects = [...model.projectLabels].map(([id, label]) => ({ id, label }));
  const split = state.split ?? 460;
  const resize = (event: PointerEvent): void => {
    const start = event.clientX;
    const move = (next: PointerEvent): void => { if (panes.current) panes.current.style.setProperty('--gantt-split', `${Math.max(160, Math.min(1200, split + next.clientX - start))}px`); };
    const up = (next: PointerEvent): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setState({ split: Math.max(160, Math.min(1200, Math.round(split + next.clientX - start))) });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    event.preventDefault();
  };
  const nudge = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    setState({ split: Math.max(160, Math.min(1200, split + (event.key === 'ArrowLeft' ? -24 : 24))) });
    event.preventDefault();
  };

  return (
    <section class={`gantt${state.table ? ' gantt--table' : ''}`} data-testid="gantt-view" aria-label={view.label} data-rows={shown.length} data-count={model.count}>
      <Toolbar
        model={model} eff={eff} state={state} switcher={gridViews.switcher} locked={locked}
        onScope={(all) => scope(all)} onScale={(scale: Scale) => setZoom(SCALE_ZOOM[scale])} onZoom={(factor) => setZoom(eff.zoom * factor)} onFit={fit}
        onToday={() => timeline.current?.scrollToDay(model.today)} onState={setState} onRun={(id) => void app.run(id)}
        onFoldAll={(folded) => setState({ collapsed: folded ? model.rows.filter((row) => row.folds).map((row) => row.id) : [] })}
      />
      {model.rows.length === 0 ? <EmptyState title={view.label} text={model.info(eff.scale)} /> : (
        <div class="gantt__panes" ref={panes} style={{ '--gantt-split': `${split}px` }}>
          <div class="gantt__table">
            <DataGrid<GanttRow>
              columns={columns} rows={rows} rowId={(row) => row.id} label={view.label} testId="gantt-grid" selectable={false}
              rowHeight={ROW_HEIGHTS[app.personal.prefs.density()]} features={{ group: false }} outline={GANTT_OUTLINE}
              viewState={gridState} onViewStateChange={(next, spelled) => gridViews.onChange({ ...next, groupBy: [], frozenRows: 0 }, spelled ? { ...spelled, groupBy: [], frozenRows: 0 } : undefined)}
              onDisplay={follow} onOpenRow={(row) => openRow(app, model, row)}
              rowClass={(row) => `gantt__row gantt__row--${row.level}`}
              menuItems={(target) => { const row = byId.get(target.rowIds[0] ?? '') ?? null; const menu = rowMenu(app, model, row, host); gridMenu.current = menu; return menu.items; }}
              onMenuRun={(id) => gridMenu.current?.run(id)}
              onExport={(table, format) => app.notifier.note(t('records.exported', { file: exportTable(app.env, table, format, { csv: csvOptionsFor(app.ws.config.pack().locale) }) }))}
            />
          </div>
          {state.table ? null : <>
            <div
              class="gantt__splitter" role="separator" aria-orientation="vertical" aria-label={t('gantt.split')} tabIndex={0} aria-valuenow={split} aria-valuemin={160} aria-valuemax={1200}
              onPointerDown={resize} onKeyDown={nudge} data-testid="gantt-splitter"
            />
            <div class="gantt__chart" style={{ paddingTop: `${offset}px` }}>
              <Timeline
                rows={shown} model={model} colors={colors} zoom={eff.zoom} scale={eff.scale} origin={first - pad} last={end + pad} rowHeight={display.rowHeight} headerHeight={display.headerHeight}
                top={top} floats={eff.floats} links={eff.links} months={months} firstWeekday={firstWeekday(app.personal.prefs.weekStart())} label={`${view.label} - ${model.info(eff.scale)}`} help={t('gantt.keys')}
                canMove={canMove} canLink={!locked && canLink(services)} tooltip={(row, hit) => tooltipOf(app, model, row, hit)} floatText={(days) => t('gantt.float', { days })}
                onScrollBy={(pixels) => { const element = scroller(); if (element) element.scrollTop += pixels; }}
                onZoom={setZoom} onOpen={(row) => openRow(app, model, row)} onMenu={menuAt} onDrag={drag} onLink={link} onApi={(next) => { timeline.current = next; }}
              />
            </div>
          </>}
        </div>
      )}
      {open?.kind === 'settings' ? (
        <SettingsDialog
          options={options} available={model.available} projectLabel={model.projectLabels.get(projectId) ?? t('gantt.scope.project')} onSave={saveSettings} onClose={() => setOpen(null)}
          values={{ all: eff.all, scale: eff.scale, showClosed: eff.showClosed, critical: eff.critical, links: eff.links, floats: eff.floats, levels: eff.levels }}
        />
      ) : null}
      {open?.kind === 'options' ? <OptionsDialog options={options} nearDays={model.nearDays} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'baseline' ? <BaselineDialog projects={projects} projectId={open.projectId} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'drag' ? <DragDialog plan={open.plan} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'menu' ? <ContextMenu at={open.at} items={open.menu.items} label={t('gantt.menu.label')} onRun={(id) => open.menu.run(id)} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
