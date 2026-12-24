// The options of the Gantt chart, edited in the application (C-PLN-36..40):
// the colours of the bars by state, of the rows, of the lines and of the
// milestones, the symbols, the threshold of a milestone "due soon". Saved as
// ONE gesture over what the pack delivers; refused whole when a value cannot
// be used.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { updateGanttOptions } from '../../../application/gantt/settings';
import type { GanttColors, GanttOptions } from '../../../domain/gantt/options';
import type { BarState } from '../../../domain/planning/gantt';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

const STATES: readonly BarState[] = ['normal', 'near', 'overdue', 'completed', 'cancelled'];
const OTHERS = ['header', 'rootRow', 'lineRow', 'today', 'separator', 'baseline', 'missing', 'stageFallback', 'noStage', 'link', 'critical'] as const;
const MARKERS = ['done', 'late', 'soon', 'open', 'other'] as const;
const SYMBOLS = ['milestone', 'critical', 'marker'] as const;

const typed = (event: Event): string => (event.target as HTMLInputElement).value;

export function OptionsDialog({ options, nearDays: near, onClose }: { options: GanttOptions; nearDays: number; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [colors, setColors] = useState<GanttColors>(options.colors);
  const [symbols, setSymbols] = useState(options.symbols);
  const [soonDays, setSoonDays] = useState(String(options.markers.soonDays));
  const [nearDays, setNearDays] = useState(String(near));
  const swatch = (label: string, value: string, change: (next: string) => void, testId: string): JSX.Element => (
    <label class="gantt__swatch"><input type="color" value={value} onInput={(event) => change(typed(event))} data-testid={testId} /> {label}</label>
  );
  const save = (): void => {
    const saved = updateGanttOptions(servicesOf(app), { colors, symbols, soonDays: Number(soonDays), nearDays: Number(nearDays) }, t('gantt.gesture.options'));
    if (!saved.ok) { void app.notifier.inform(app.say(saved.refusal), { title: t('gantt.options.title'), level: 'warning' }); return; }
    app.notifier.note(t('gantt.options.saved'), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    onClose();
  };
  return (
    <Dialog
      title={t('gantt.options.title')} onClose={onClose} wide testId="gantt-options"
      footer={<>
        <Button onClick={onClose}>{t('gantt.settings.cancel')}</Button>
        <Button variant="primary" onClick={save} data-testid="gantt-options-save"><span data-autofocus>{t('gantt.options.save')}</span></Button>
      </>}
    >
      <fieldset class="gantt__set gantt__set--grid">
        <legend>{t('gantt.options.states')}</legend>
        {STATES.map((state) => (
          <span key={state} class="gantt__pair">
            {swatch(t(`gantt.state.${state}`), colors.states[state].fill, (fill) => setColors({ ...colors, states: { ...colors.states, [state]: { ...colors.states[state], fill } } }), `gantt-color-${state}`)}
            {swatch('', colors.states[state].text, (text) => setColors({ ...colors, states: { ...colors.states, [state]: { ...colors.states[state], text } } }), `gantt-color-${state}-text`)}
          </span>
        ))}
      </fieldset>
      <fieldset class="gantt__set gantt__set--grid">
        <legend>{t('gantt.options.others')}</legend>
        {OTHERS.map((key) => swatch(t(`gantt.options.${key}`), colors[key], (value) => setColors({ ...colors, [key]: value }), `gantt-color-${key}`))}
      </fieldset>
      <fieldset class="gantt__set gantt__set--grid">
        <legend>{t('gantt.options.markers')}</legend>
        {MARKERS.map((key) => swatch(key === 'other' ? t('gantt.options.other') : t(`gantt.marker.${key}`), colors.markers[key], (value) => setColors({ ...colors, markers: { ...colors.markers, [key]: value } }), `gantt-color-marker-${key}`))}
      </fieldset>
      <fieldset class="gantt__set gantt__set--grid">
        <legend>{t('gantt.options.symbols')}</legend>
        {SYMBOLS.map((key) => (
          <label key={key} class="gantt__swatch">
            <input class="input gantt__symbol" maxLength={3} value={symbols[key]} onInput={(event) => setSymbols({ ...symbols, [key]: typed(event) })} data-testid={`gantt-symbol-${key}`} /> {t(`gantt.options.symbol.${key}`)}
          </label>
        ))}
      </fieldset>
      <label class="gantt__set">{t('gantt.settings.near')}{' '}
        <input type="number" class="input input--numeric" min={0} value={nearDays} onInput={(event) => setNearDays(typed(event))} data-testid="gantt-options-near" />
      </label>
      <label class="gantt__set">{t('gantt.options.soonDays')}{' '}
        <input type="number" class="input input--numeric" min={0} value={soonDays} onInput={(event) => setSoonDays(typed(event))} data-testid="gantt-options-soon" />
      </label>
    </Dialog>
  );
}
