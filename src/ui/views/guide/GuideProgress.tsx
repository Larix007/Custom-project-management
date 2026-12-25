// The progress of the setup, shown where the user looks: a small mark in the
// rail of the shell (while steps remain and the guide is closed) and a widget
// of the dashboard with every step and its state.
import type { JSX } from 'preact';
import { guideProgress } from '../../../application/guide/context';
import { progressPercent } from '../../../domain/guide/model';
import { Button } from '../../kit/Button';
import { ProgressBar } from '../../kit/Pill';
import { useApp, useDataVersion } from '../../shell/app-context';
import { openGuide, resumeGuide } from './commands';
import { useGuideUi } from './GuideWindow';

/** In the rail: "3/7", opening the guide on the first step still to do. */
export function GuideChip(): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  const ui = useGuideUi();
  const progress = guideProgress(app.ws);
  if (!progress || ui.open || progress.later || progress.total === 0 || progress.current === '') return null;
  const label = app.t('guide.chip', { done: progress.done, total: progress.total, title: progress.title });
  return (
    <button type="button" class="guide-chip" title={label} aria-label={label} onClick={() => resumeGuide(app)} data-testid="guide-chip">
      <span class="guide-chip__count">{progress.done}/{progress.total}</span>
    </button>
  );
}

/** On the dashboard: the steps of the setup, what is done, what is left, and the way into the guide. */
export function GuideWidget(): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const progress = guideProgress(app.ws);
  if (!progress) return <p class="widget__empty">{t('guide.none')}</p>;
  return (
    <div class="guide-widget" data-testid="guide-widget">
      <ProgressBar value={progressPercent(progress)} label={t('guide.widget.progress', { done: progress.done, total: progress.total })} />
      <ul class="guide-widget__steps">
        {progress.steps.map((step) => (
          <li key={step.id} class={`guide-widget__step guide-widget__step--${step.state}`}>
            <button type="button" class="guide-widget__link" onClick={() => openGuide(app, step.id)}>
              <span aria-hidden="true">{step.state === 'done' ? '✓' : step.state === 'skipped' ? '–' : '○'}</span> {step.name}
              <small> {t(`guide.state.${step.state}`)}{step.optional ? ` · ${t('guide.optional')}` : ''}</small>
            </button>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="primary" onClick={() => resumeGuide(app)} data-testid="guide-widget-open">{progress.current === '' ? t('guide.review') : t('guide.continue')}</Button>
    </div>
  );
}
