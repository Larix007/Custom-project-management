// The derived multi-section report (view kind "report"; the Tracker pack
// names it "Budget Variance", F-VAR-01): computed at each reading from the
// data — never stored, never refreshed by hand (R-VAR-44, F-VAR-02) — and
// shown section by section on the shared grid, read-only (F-VAR-17). The
// sections, their columns, the levels, the thresholds and every word come
// from the pack. Double click and the context menu open what a row names
// (F-VAR-09, F-VAR-12, F-VAR-14).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { MenuItem } from '../../../application/commands';
import { exportTable } from '../../../application/tables/export';
import { itemEntity, openAction, orderEntity, rowActions, type RowAction } from '../../../application/variance/actions';
import { commentPreset, eventOptions } from '../../../application/variance/events';
import { reportTable } from '../../../application/variance/export';
import { varianceReport, wordsOf } from '../../../application/variance/report';
import type { MonthKey } from '../../../domain/util/dates';
import type { ReportRow } from '../../../domain/variance/report';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { usePrintSheet } from '../../kit/print-sheet';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import { SCurve, VarianceBars } from './Charts';
import { printSheet } from './print';
import { SectionGrid } from './SectionGrid';
import { chartDimensionLabel, originOf, servicesOf, varianceUi } from './state';

// The reader's choice to see the charts holds while the application is open.
let chartsShown = true;

export function ReportView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const [active, setActive] = useState<ReportRow | null>(null);
  const [charts, setCharts] = useState(chartsShown);
  const formats = app.formats();
  const signs = { group: formats.group, decimal: formats.decimal };
  const result = varianceReport(servicesOf(app), projectId, { title: view.label, signs });
  if (!result) return <EmptyState icon="list" title={t(ws.store.table(app.projectEntity).get(projectId) ? 'variance.empty.noReport' : 'variance.empty.noProject')} />;
  const { ctx, report, data } = result;
  const words = wordsOf(ctx, signs);
  const readOnly = ws.store.readOnly().on;
  const events = eventOptions(ctx);
  const origin = originOf(app, projectId, ctx.options.backView);
  const links = ctx.options.links.filter((id) => app.registry.get(id) !== undefined);

  // F-VAR-11: the comment of a month is an event of the project, begun for the reader.
  const comment = (month: MonthKey | undefined): void => {
    const preset = month ? commentPreset(ctx, projectId, month, words.month(month)) : undefined;
    if (!preset) { app.notifier.note(t('variance.comment.notMonth'), { level: 'warning' }); return; }
    app.openCreate(preset.entity, preset.values, preset.hidden);
  };
  const back = (): void => { if (origin) app.navigate({ page: 'project', projectId, viewId: origin.id }); };
  const exportAll = (): void => {
    const file = exportTable(app.env, reportTable(report, report.title, signs), 'xlsx');
    app.notifier.note(t('records.exported', { file }));
  };
  const state = { readOnly, back: origin !== undefined, eventMonths: data.events };
  const run = (id: string, target: string | undefined): void => {
    const record = (entity: string | undefined): void => { if (entity && target) app.openRecord(entity, target); };
    if (id === 'order') record(orderEntity(ctx));
    else if (id === 'item') record(itemEntity(ctx));
    else if (id === 'line') record(ctx.lineEntity);
    else if (id === 'gone') app.notifier.note(t('variance.menu.orderGone'), { level: 'warning' });
    else if (id === 'comment') comment(target as MonthKey | undefined);
    else if (id === 'events') varianceUi.set({ events: { projectId, month: target as MonthKey | undefined } });
    else if (id === 'project') app.openRecord(app.projectEntity, projectId);
    else if (id === 'back') back();
    else if (id === 'filters') varianceUi.set({ filters: { projectId } });
    else void app.run(id);
  };
  // F-VAR-09, F-VAR-12: the double click; F-VAR-14, C-VAR-57: the menu, the commands of the other features and the copy after its own lines.
  const open = (row: ReportRow): void => { const action = openAction(ctx, row, state); if (action) run(action.id, action.target); };
  const label = (action: RowAction): string => (action.id === 'order' ? t('variance.menu.openOrder') : action.id === 'comment' ? t('variance.menu.comment')
    : action.id === 'item' ? t('variance.menu.openItem') : action.id === 'line' ? t('variance.menu.openLine')
      : action.id === 'events' ? t(action.target ? 'variance.menu.events' : 'variance.toolbar.events') : action.id === 'project' ? t('variance.menu.openProject')
        : action.id === 'back' ? t('variance.toolbar.back', { view: origin?.label ?? '' }) : t('variance.menu.filters'));
  const menu = (row: ReportRow | undefined): MenuItem[] => {
    const actions = rowActions(ctx, row, state);
    const group = (name: RowAction['group']): MenuItem[] => actions.filter((action) => action.group === name).map((action) => ({ kind: 'command', id: action.id, label: label(action), enabled: true }));
    const quick = group('quick');
    return [...quick, ...(quick.length > 0 ? [{ kind: 'separator' } as MenuItem] : []), ...group('open'), ...app.menu(links), { kind: 'separator' }, ...group('view'), { kind: 'separator' }, ...app.menu(['grid.copy'])];
  };
  const onMenu = (id: string, row: ReportRow | undefined): void => run(id, rowActions(ctx, row, state).find((action) => action.id === id)?.target);
  const monthOf = (row: ReportRow | null): MonthKey | undefined => row?.targets?.find((candidate) => candidate.kind === 'month')?.id as MonthKey | undefined;
  const chartWords = { t, money: words.money, month: words.month };
  const hasCharts = result.curve.length > 0 || result.bars.length > 0;
  const dimensionLabel = chartDimensionLabel(app, ctx);

  // C-VAR-55: the report alone on the page, through the printing of the host.
  const { host } = app.env;
  const paper = usePrintSheet(() => printSheet(report, signs), 'variance-printing');

  return (
    <div class="variance" data-testid="variance-view">
      <div class="variance__bar" role="toolbar" aria-label={report.title}>
        <Button size="sm" icon="filter" onClick={() => varianceUi.set({ filters: { projectId } })} data-testid="variance-filters-open">{t('variance.toolbar.filters')}</Button>
        {events ? <Button size="sm" icon="calendar" onClick={() => varianceUi.set({ events: { projectId } })} data-testid="variance-events-open">{t('variance.toolbar.events')}</Button> : null}
        {events && !readOnly ? <Button size="sm" icon="edit" onClick={() => comment(monthOf(active))} data-testid="variance-comment">{t('variance.toolbar.comment')}</Button> : null}
        {links.map((id) => <Button key={id} size="sm" onClick={() => void app.run(id)} data-testid={`variance-link-${id}`}>{app.registry.label(id, app.ctx())}</Button>)}
        {origin ? <Button size="sm" icon="chevronLeft" onClick={back} data-testid="variance-back">{t('variance.toolbar.back', { view: origin.label })}</Button> : null}
        <span class="variance__spacer" />
        {hasCharts ? <Button size="sm" pressed={charts} onClick={() => { chartsShown = !charts; setCharts(chartsShown); }} data-testid="variance-charts-toggle">{t('variance.toolbar.charts')}</Button> : null}
        <Button size="sm" icon="download" onClick={exportAll} data-testid="variance-export">{t('variance.toolbar.export')}</Button>
        <Button size="sm" disabled={host ? false : t('maintenance.print.none')} onClick={() => { if (host) paper.print(() => host.print()); }} data-testid="variance-print-open">{t('variance.toolbar.print')}</Button>
        {readOnly ? null : <Button size="sm" icon="settings" onClick={() => varianceUi.set({ options: true })} data-testid="variance-options-open">{t('variance.toolbar.options')}</Button>}
      </div>
      <div class="variance__body">
        <p class="variance__info" data-testid="variance-info">{report.info.join('  --  ')}</p>
        {result.reference.unknown !== undefined ? (
          <p class="variance__notice" role="status" data-testid="variance-notice">{t('variance.unknownVersion', { project: data.project.label, version: result.reference.unknown })}</p>
        ) : null}
        {hasCharts && charts ? (
          <div class="variance__charts" data-testid="variance-charts">
            {result.curve.length > 0 ? <section class="variance__chart"><h3>{t('variance.chart.sCurve')}</h3><SCurve points={result.curve} statusMonth={data.earned?.statusMonth ?? data.currentMonth} words={chartWords} /></section> : null}
            {result.bars.length > 0 ? <section class="variance__chart"><h3>{t('variance.chart.bars', { dimension: dimensionLabel })}</h3><VarianceBars bars={result.bars} dimension={dimensionLabel} words={chartWords} /></section> : null}
          </div>
        ) : null}
        {report.sections.map((section) => (
          <section key={section.id} class="variance-section" data-testid={`variance-section-${section.id}`}>
            <h3 class="variance-section__title">{section.title}</h3>
            <SectionGrid section={section} signs={signs} onOpen={open} onActive={setActive} menu={menu} onMenu={onMenu} />
            {section.notes.length > 0 ? <ul class="variance-section__notes">{section.notes.map((note) => <li key={note}>{note}</li>)}</ul> : null}
          </section>
        ))}
      </div>
    </div>
  );
}
