// The widgets of the overview of a project: its lifecycle, the dates that
// matter, the progress step by step, the next gate and the last changes.
// They are dashboard widgets like any other: the user moves, resizes, removes
// and adds them, and the pack says which ones a project opens on.
import type { JSX } from 'preact';
import { projectHistory, projectKeyDates, projectNextGate, projectProgress, overviewOptions } from '../../../application/overview/overview';
import { Pill } from '../../kit/Pill';
import { useApp, useDataVersion } from '../../shell/app-context';
import { LifecycleStrip } from '../../shell/LifecycleStrip';
import type { WidgetProps } from '../../shell/plugins';

function Empty({ text }: { text: string }): JSX.Element {
  return <p class="widget__empty">{text}</p>;
}

/** A widget of the overview on the home page has no project to read. */
function NeedsProject(): JSX.Element {
  return <Empty text={useApp().t('overview.needsProject')} />;
}

function useDays(): (days: number | null, late?: boolean) => string {
  const { t } = useApp();
  return (days, late = false) => (days === null ? ''
    : days === 0 ? t('overview.days.today')
      : days > 0 ? t('overview.days.left', { count: days })
        : t(late ? 'overview.days.late' : 'overview.days.past', { count: -days }));
}

/** The steps of the project in order, each with its state (the strip of the pack). */
export function LifecycleWidget({ projectId }: WidgetProps): JSX.Element {
  useDataVersion();
  if (!projectId) return <NeedsProject />;
  return <div class="overview__lifecycle" data-testid="overview-lifecycle"><LifecycleStrip projectId={projectId} /></div>;
}

export function KeyDatesWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const days = useDays();
  if (!projectId) return <NeedsProject />;
  const formats = app.formats();
  const dates = projectKeyDates(app.ws, projectId);
  return (
    <dl class="overview__dates" data-testid="overview-key-dates">
      {dates.map((line) => (
        <div key={line.key} class="overview__date" data-key={line.key}>
          <dt title={line.computed ? t('overview.date.computed') : undefined}>
            {line.computed ? t(`overview.date.${line.key}`) : line.label}
          </dt>
          <dd>
            {line.date ? <span class="overview__date-value">{formats.date(line.date)}</span> : <span class="muted">{t('overview.date.none')}</span>}
            {line.date ? <span class="overview__days muted">{days(line.days)}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Bar({ percent, color }: { percent: number | null; color?: string }): JSX.Element {
  return (
    <span class="overview__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}>
      <span style={{ width: `${percent ?? 0}%`, ...(color ? { background: color } : {}) }} />
    </span>
  );
}

export function ProgressWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  if (!projectId) return <NeedsProject />;
  const progress = projectProgress(app.ws, projectId);
  const steps = overviewOptions(app.ws).steps;
  if (progress.total === 0 && progress.steps.every((step) => step.id === '')) return <Empty text={t('overview.progress.nothing')} />;
  const open = (id: string): void => {
    if (steps && id) app.openRecord(steps.entity, id, progress.steps.map((step) => step.id).filter(Boolean));
  };
  return (
    <div class="overview__progress" data-testid="overview-progress">
      <div class="overview__step overview__step--all">
        <span class="overview__step-name">{t('overview.progress.all')}</span>
        <Bar percent={progress.percent} />
        <span class="overview__percent" data-testid="overview-progress-total">{progress.percent === null ? '—' : `${progress.percent} %`}</span>
      </div>
      <ul class="overview__steps">
        {progress.steps.map((step) => (
          <li key={step.id || '_none'} class="overview__step" data-testid="overview-step" data-step={step.id}>
            {step.id ? <button type="button" class="overview__step-name overview__link" onClick={() => open(step.id)}>{step.title}</button>
              : <span class="overview__step-name muted">{t('overview.progress.none')}</span>}
            <Bar percent={step.percent} color={step.color} />
            <span class="overview__percent">{step.percent === null ? '—' : `${step.percent} %`}</span>
            <span class="overview__step-meta muted">
              {step.total === 0 ? t('overview.progress.empty') : t('overview.progress.count', { done: step.done, total: step.total })}
              {step.late > 0 ? <span class="widget__late"> · {t('overview.progress.late', { count: step.late })}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NextGateWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const days = useDays();
  if (!projectId) return <NeedsProject />;
  const spec = overviewOptions(app.ws).gate;
  const gate = projectNextGate(app.ws, projectId);
  if (!spec || !gate) return <Empty text={t('overview.gate.none')} />;
  if (!gate.id) return <Empty text={t('overview.gate.allDecided', { total: gate.total })} />;
  const def = app.ws.store.entityDef(spec.entity);
  const list = spec.statusList ?? def?.fields.find((field) => field.key === spec.status)?.list ?? '';
  const value = app.ws.lists.values(list).find((candidate) => candidate.value === app.ws.lists.resolve(list, gate.status));
  return (
    <div class="overview__gate" data-testid="overview-next-gate">
      <button type="button" class="overview__gate-title overview__link" onClick={() => app.openRecord(spec.entity, gate.id)}>{gate.title}</button>
      <div class="overview__gate-line">
        {value ? <Pill label={value.label ?? value.value} color={value.color} /> : null}
        {gate.date ? <span>{app.formats().date(gate.date)}</span> : <span class="muted">{t('overview.date.none')}</span>}
        {gate.days !== null ? <span class={gate.days < 0 ? 'widget__late' : 'muted'}>{days(gate.days, true)}</span> : null}
      </div>
      {gate.step ? <div class="muted">{t('overview.gate.closes', { step: gate.step })}</div> : null}
      <div class="muted">{t('overview.gate.remaining', { remaining: gate.remaining, total: gate.total })}</div>
    </div>
  );
}

export function ProjectHistoryWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  if (!projectId) return <NeedsProject />;
  const lines = projectHistory(app.ws, projectId, 8);
  const formats = app.formats();
  if (lines.length === 0) return <Empty text={t('overview.history.none')} />;
  return (
    <ul class="widget__list" data-testid="overview-history">
      {lines.map((line) => (
        <li key={line.id} class="widget__line">
          <span class="widget__item-title">{app.gestureName(line.label)}</span>
          <span class="widget__item-meta muted">
            <span>{line.by}</span>
            <span>{formats.date(line.at.replace('T', ' ').replace(/(:\d\d)(\.\d+)?Z$/, '$1'))}</span>
            <span>{t('overview.history.records', { count: line.records })}</span>
          </span>
        </li>
      ))}
      <li><button type="button" class="widget__more" onClick={() => void app.run('history.open')}>{t('overview.history.open')}</button></li>
    </ul>
  );
}
