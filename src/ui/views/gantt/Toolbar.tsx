// The bar of the Gantt chart: scope (F-PLN-26), time scale and zoom
// (F-PLN-33), what is drawn (links, critical path, closed items, floats), the
// saved views, the baseline (F-PLN-32), the settings (F-PLN-25) and the
// exports; under it the information line and the legends (F-PLN-34, R-PLN-53).
import type { JSX } from 'preact';
import type { GanttModel } from '../../../application/gantt/model';
import { SCALES, type Scale } from '../../../domain/gantt/axis';
import type { Effective, GanttState } from '../../../domain/gantt/settings';
import { Button } from '../../kit/Button';
import { MenuButton } from '../../kit/Menu';
import { Segmented } from '../../kit/Segmented';
import { useApp } from '../../shell/app-context';

export interface ToolbarProps {
  model: GanttModel;
  eff: Effective;
  state: GanttState;
  switcher: JSX.Element;
  locked: boolean;
  onScope(all: boolean): void;
  onScale(scale: Scale): void;
  onZoom(factor: number): void;
  onFit(): void;
  onToday(): void;
  onState(patch: Partial<GanttState>): void;
  onFoldAll(folded: boolean): void;
  onRun(id: string): void;
}

const STATES = ['overdue', 'near', 'normal', 'completed', 'cancelled'] as const;

export function Toolbar(props: ToolbarProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { model, eff, state } = props;
  const colors = model.options.colors;
  const toggle = (key: 'links' | 'critical' | 'showClosed' | 'floats', label: string, on: boolean): JSX.Element => (
    <Button size="sm" variant="ghost" pressed={on} onClick={() => props.onState({ [key]: !on })} data-testid={`gantt-toggle-${key}`}>{t(label)}</Button>
  );
  return (
    <header class="gantt__head">
      <div class="gantt__bar" role="toolbar" aria-label={t('gantt.title')}>
        <Segmented
          label={t('gantt.scope')} value={eff.all ? 'all' : 'project'} onChange={(value) => props.onScope(value === 'all')}
          options={[{ value: 'project', label: t('gantt.scope.project') }, { value: 'all', label: t('gantt.scope.all') }]}
        />
        <Segmented label={t('gantt.scale')} value={eff.scale} onChange={props.onScale} options={SCALES.map((scale) => ({ value: scale, label: t(`gantt.scale.${scale}`) }))} />
        <span class="gantt__group">
          <Button size="sm" variant="ghost" onClick={() => props.onZoom(0.8)} aria-label={t('gantt.zoom.out')} title={t('gantt.zoom.out')} data-testid="gantt-zoom-out">−</Button>
          <Button size="sm" variant="ghost" onClick={() => props.onZoom(1.25)} aria-label={t('gantt.zoom.in')} title={t('gantt.zoom.in')} data-testid="gantt-zoom-in">+</Button>
          <Button size="sm" variant="ghost" onClick={props.onFit} data-testid="gantt-fit">{t('gantt.zoom.fit')}</Button>
          <Button size="sm" variant="ghost" icon="calendar" onClick={props.onToday} data-testid="gantt-today">{t('gantt.zoom.today')}</Button>
        </span>
        <span class="gantt__group">
          {toggle('links', 'gantt.toggle.links', eff.links)}
          {toggle('critical', 'gantt.toggle.critical', eff.critical)}
          {toggle('showClosed', 'gantt.toggle.closed', eff.showClosed)}
          {toggle('floats', 'gantt.toggle.floats', eff.floats)}
        </span>
        <span class="gantt__group">
          <Button size="sm" variant="ghost" icon="chevronUp" onClick={() => props.onFoldAll(true)} aria-label={t('gantt.foldAll')} title={t('gantt.foldAll')} data-testid="gantt-fold-all" />
          <Button size="sm" variant="ghost" icon="chevronDown" onClick={() => props.onFoldAll(false)} aria-label={t('gantt.unfoldAll')} title={t('gantt.unfoldAll')} data-testid="gantt-unfold-all" />
          <Button size="sm" variant="ghost" icon="list" pressed={state.table} onClick={() => props.onState({ table: !state.table })} data-testid="gantt-table">{t('gantt.table')}</Button>
        </span>
        <span class="gantt__spacer" />
        {props.switcher}
        <Button size="sm" variant="ghost" onClick={() => props.onRun('gantt.baseline')} data-testid="gantt-baseline-open">{t('gantt.baseline.open')}</Button>
        <MenuButton
          size="sm" icon="download" text={t('gantt.export')} label={t('gantt.export')} testId="gantt-export"
          items={() => app.menu(['gantt.export.svg', 'gantt.export.png', 'gantt.export.print']).map((item) => (item.kind === 'command' ? { ...item, label: t(item.id) } : item))} onRun={props.onRun}
        />
        <MenuButton size="sm" icon="settings" label={t('gantt.settings.title')} testId="gantt-settings-open" items={() => app.menu(['gantt.settings', 'gantt.options', '-', 'planning.options'])} onRun={props.onRun} />
      </div>
      <p class="gantt__info" data-testid="gantt-info">{model.info(eff.scale)}</p>
      <div class="gantt__legend" data-testid="gantt-legend">
        <span class="gantt__chips" aria-hidden="true">
          {STATES.map((key) => <span key={key} class="gantt__chip" style={{ background: colors.states[key].fill, color: colors.states[key].text }}>{t(`gantt.state.${key}`)}</span>)}
          {model.legend.map((stage) => <span key={stage.rank} class="gantt__chip gantt__chip--stage"><i style={{ background: stage.color }} />{stage.name}</span>)}
        </span>
        <span class="gantt__legend-text">{model.legendText}</span>
      </div>
      {model.baselineNote !== '' ? <p class={`gantt__note${model.baselineWarning ? ' gantt__note--warning' : ''}`} data-testid="gantt-baseline-note">{model.baselineNote}</p> : null}
    </header>
  );
}
