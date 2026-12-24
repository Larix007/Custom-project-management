// The options of the planning, edited in the application: the calendar
// (calendar days, or a working week and its days off), the modes offered, the
// thresholds. Saved as one gesture of the history; every calculation reads
// them at once.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { planningOptions } from '../../../application/planning/context';
import { updatePlanningOptions } from '../../../application/planning/options';
import type { PlanMode } from '../../../domain/planning/lines';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const MODES: PlanMode[] = ['selected', 'first', 'last'];
const REQUIRED = ['name', 'reason', 'approvedBy'] as const;
const toggled = <T,>(list: readonly T[], value: T, on: boolean): T[] => (on ? [...new Set([...list, value])] : list.filter((item) => item !== value));

export function OptionsDialog({ onClose }: { onClose(): void }): JSX.Element {
  const app = useApp();
  const current = planningOptions(app.ws);
  const [mode, setMode] = useState(current.calendar.mode);
  const [week, setWeek] = useState<number[]>([...current.calendar.week]);
  const [holidays, setHolidays] = useState(current.calendar.holidays.join('\n'));
  const [modes, setModes] = useState<PlanMode[]>([...current.modes]);
  const [maxPasses, setMaxPasses] = useState(String(current.maxPasses));
  const [criticalFloat, setCriticalFloat] = useState(String(current.criticalFloat));
  const [emptyLeadTime, setEmptyLeadTime] = useState(current.emptyLeadTime === undefined ? '' : String(current.emptyLeadTime));
  const [nearDays, setNearDays] = useState(String(current.gantt.nearDays ?? 14));
  const [required, setRequired] = useState([...(current.baselines?.required ?? [])]);
  const text = (event: Event): string => (event.target as HTMLInputElement).value;
  const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
  const save = (): void => {
    const result = updatePlanningOptions(servicesOf(app), {
      calendar: { mode, week, holidays: holidays.split(/[\s,;]+/).filter((day) => day !== '') },
      modes, maxPasses: Number(maxPasses), criticalFloat: Number(criticalFloat), emptyLeadTime: emptyLeadTime.trim() === '' ? null : Number(emptyLeadTime),
      nearDays: Number(nearDays), ...(current.baselines ? { baselineRequired: required } : {}),
    }, app.t('planning.options.title'));
    if (!result.ok) { void app.notifier.inform(result.refusal.message, { level: 'warning' }); return; }
    onClose();
  };
  const number = (label: string, value: string, set: (next: string) => void, testId: string): JSX.Element => (
    <label class="field__label" style={{ display: 'block' }}>{app.t(label)}{' '}<input type="number" class="input input--numeric" min={0} value={value} onInput={(event) => set(text(event))} data-testid={testId} /></label>
  );
  return (
    <Dialog
      title={app.t('planning.options.title')} onClose={onClose} testId="planning-options"
      footer={<>
        <Button onClick={onClose}>{app.t('planning.preview.cancel')}</Button>
        <Button variant="primary" onClick={save}><span data-autofocus>{app.t('planning.options.save')}</span></Button>
      </>}
    >
      <div class="stack">
      <label class="field__label" style={{ display: 'block' }}>{app.t('planning.options.calendar')}{' '}
        <select class="input" value={mode} onChange={(event) => setMode((event.target as HTMLSelectElement).value === 'working' ? 'working' : 'calendar')} data-testid="planning-calendar-mode">
          <option value="calendar">{app.t('planning.options.calendarDays')}</option>
          <option value="working">{app.t('planning.options.workingDays')}</option>
        </select>
      </label>
      {mode === 'working' && <>
        <fieldset><legend>{app.t('planning.options.week')}</legend>
          {DAYS.map((day) => (
            <label key={day}><input type="checkbox" checked={week.includes(day)} onChange={(event) => setWeek(toggled(week, day, checked(event)))} /> {app.t(`planning.day.${day}`)}{' '}</label>
          ))}
        </fieldset>
        <label class="field__label" style={{ display: 'block' }}>{app.t('planning.options.holidays')}
          <textarea class="input" rows={4} value={holidays} onInput={(event) => setHolidays(text(event))} data-testid="planning-holidays" style={{ display: 'block' }} />
        </label>
      </>}
      <fieldset><legend>{app.t('planning.options.modes')}</legend>
        {MODES.map((candidate) => (
          <label key={candidate}><input type="checkbox" checked={modes.includes(candidate)} onChange={(event) => setModes(toggled(modes, candidate, checked(event)))} /> {app.t(`planning.mode.${candidate}`)}{' '}</label>
        ))}
      </fieldset>
      {number('planning.options.maxPasses', maxPasses, setMaxPasses, 'planning-max-passes')}
      {number('planning.options.criticalFloat', criticalFloat, setCriticalFloat, 'planning-critical-float')}
      {number('planning.options.emptyLeadTime', emptyLeadTime, setEmptyLeadTime, 'planning-empty-lead')}
      {number('planning.options.nearDays', nearDays, setNearDays, 'planning-near-days')}
      {current.baselines && (
        <fieldset><legend>{app.t('planning.options.required')}</legend>
          {REQUIRED.map((key) => (
            <label key={key}><input type="checkbox" checked={required.includes(key)} onChange={(event) => setRequired(toggled(required, key, checked(event)))} /> {app.t(`planning.baseline.${key}`)}{' '}</label>
          ))}
        </fieldset>
      )}
      </div>
    </Dialog>
  );
}
