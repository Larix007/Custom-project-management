// The dialogs of the Gantt chart: its settings (F-PLN-25: scope, scale, closed
// items, critical path, rows drawn), the baseline it shows (F-PLN-32) and the
// preview of a drag (what moves on the item, what follows downstream). Each
// one writes through a use case when it is confirmed, never before.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { applyDrag, type DownstreamRow, type DragPlan } from '../../../application/gantt/edits';
import { scopeWordOf } from '../../../application/gantt/settings';
import { baselineVersions } from '../../../application/planning/baselines';
import { chooseGanttBaseline } from '../../../application/planning/gantt';
import { planningOptions } from '../../../application/planning/context';
import { SCALES, type Scale } from '../../../domain/gantt/axis';
import { LEVEL_KEYS, type GanttOptions, type LevelKey } from '../../../domain/gantt/options';
import type { LevelFlags } from '../../../domain/gantt/rows';
import { choiceOf } from '../../../domain/planning/gantt';
import { textOf } from '../../../domain/util/text';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export interface SettingsValues { all: boolean; scale: Scale; showClosed: boolean; critical: boolean; links: boolean; floats: boolean; levels: LevelFlags }

const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;

/** F-PLN-25: the settings of the chart; OK is greyed while no level of rows is ticked. */
export function SettingsDialog(props: { options: GanttOptions; available: LevelFlags; values: SettingsValues; projectLabel: string; onSave(values: SettingsValues): void; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [values, setValues] = useState(props.values);
  const set = (patch: Partial<SettingsValues>): void => setValues({ ...values, ...patch });
  const usable = values.levels.root || values.levels.line || values.levels.item;
  const check = (label: string, on: boolean, change: (next: boolean) => void, testId: string, disabled = false): JSX.Element => (
    <label class="gantt__check"><input type="checkbox" checked={on} disabled={disabled} onChange={(event) => change(checked(event))} data-testid={testId} /> {label}</label>
  );
  return (
    <Dialog
      title={t('gantt.settings.title')} onClose={props.onClose} testId="gantt-settings"
      footer={<>
        <Button onClick={props.onClose}>{t('gantt.settings.cancel')}</Button>
        <Button variant="primary" disabled={!usable ? app.say({ code: 'GANTT_LEVELS', message: '' }) : false} onClick={() => props.onSave(values)} data-testid="gantt-settings-ok"><span data-autofocus>{t('gantt.settings.ok')}</span></Button>
      </>}
    >
      <fieldset class="gantt__set">
        <legend>{t('gantt.scope')}</legend>
        <label class="gantt__check"><input type="radio" name="gantt-scope" checked={!values.all} onChange={() => set({ all: false })} data-testid="gantt-scope-project" /> {props.projectLabel}</label>
        <label class="gantt__check"><input type="radio" name="gantt-scope" checked={values.all} onChange={() => set({ all: true })} data-testid="gantt-scope-all" /> {t('gantt.scope.all')}</label>
      </fieldset>
      <label class="gantt__set">{t('gantt.scale')}{' '}
        <select class="input" value={values.scale} onChange={(event) => set({ scale: (event.target as HTMLSelectElement).value as Scale })} data-testid="gantt-settings-scale">
          {SCALES.map((scale) => <option key={scale} value={scale}>{t(`gantt.scale.${scale}`)}</option>)}
        </select>
      </label>
      <fieldset class="gantt__set">
        <legend>{t('gantt.settings.levels')}</legend>
        {LEVEL_KEYS.filter((key) => props.available[key]).map((key: LevelKey) => check(
          `${t(`gantt.level.${key}`)}${key === 'subItems' ? ` - ${t('gantt.level.subItemsHelp')}` : ''}`, values.levels[key] && (key !== 'subItems' || values.levels.item),
          (on) => set({ levels: { ...values.levels, [key]: on } }), `gantt-level-${key}`, key === 'subItems' && !values.levels.item,
        ))}
      </fieldset>
      <fieldset class="gantt__set">
        {check(t('gantt.settings.closed'), values.showClosed, (on) => set({ showClosed: on }), 'gantt-settings-closed')}
        {check(t('gantt.settings.critical'), values.critical, (on) => set({ critical: on }), 'gantt-settings-critical')}
        {check(t('gantt.settings.links'), values.links, (on) => set({ links: on }), 'gantt-settings-links')}
        {check(t('gantt.settings.floats'), values.floats, (on) => set({ floats: on }), 'gantt-settings-floats')}
      </fieldset>
    </Dialog>
  );
}

/** F-PLN-32, R-PLN-51: the version of the schedule drawn under the bars, one choice per project; an altered one asks first. */
export function BaselineDialog(props: { projects: { id: string; label: string }[]; projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const services = servicesOf(app);
  const [projectId, setProjectId] = useState(props.projects.some((project) => project.id === props.projectId) ? props.projectId : props.projects[0]?.id ?? '');
  const project = props.projects.find((candidate) => candidate.id === projectId);
  const versions = projectId === '' ? [] : baselineVersions(services, projectId);
  const key = planningOptions(services).gantt.baselineSetting;
  const stored = key ? textOf(app.ws.settings.get(key)) : '';
  const number = project ? scopeWordOf(services, project.id) : '';
  const current = project ? choiceOf(stored, number) || choiceOf(stored, project.id) : '';
  const [picked, setPicked] = useState<string | null>(null);
  const value = picked ?? current;
  const show = async (): Promise<void> => {
    if (!project) return;
    const version = versions.find((candidate) => candidate.id === value);
    if (value !== '' && !version) { void app.notifier.inform(t('gantt.baseline.choose'), { title: t('gantt.baseline.title'), level: 'warning' }); return; }
    if (version && !version.intact && !(await app.notifier.confirm(`${t('gantt.baseline.alteredQ')}\n\n${t('gantt.baseline.alteredDetail')}`, { title: t('gantt.baseline.title') }))) return;
    if (/[;=]/.test(number)) { void app.notifier.inform(app.say({ code: 'GANTT_BASELINE_KEY', message: '', params: { project: number } }), { level: 'warning' }); return; }
    const saved = chooseGanttBaseline(services, project.id, value);
    if (!saved.ok) { app.notifier.note(app.say(saved.refusal), { level: 'warning' }); return; }
    props.onClose();
  };
  return (
    <Dialog
      title={t('gantt.baseline.title')} onClose={props.onClose} testId="gantt-baseline"
      footer={<>
        <Button onClick={() => { props.onClose(); void app.run('planning.baseline.take'); }} data-testid="gantt-baseline-take">{t('gantt.baseline.take')}</Button>
        <Button onClick={props.onClose}>{t('gantt.settings.cancel')}</Button>
        <Button variant="primary" onClick={() => void show()} disabled={!project || !key} data-testid="gantt-baseline-show"><span data-autofocus>{t('gantt.baseline.show')}</span></Button>
      </>}
    >
      {props.projects.length > 1 ? (
        <label class="gantt__set">{t('gantt.baseline.project')}{' '}
          <select class="input" value={projectId} onChange={(event) => { setProjectId((event.target as HTMLSelectElement).value); setPicked(null); }} data-testid="gantt-baseline-project">
            {props.projects.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
          </select>
        </label>
      ) : <p>{project?.label}</p>}
      {versions.length === 0 && project ? <p data-testid="gantt-baseline-empty">{t('gantt.baseline.empty', { project: project.label })}</p> : null}
      <label class="gantt__set">{t('gantt.baseline.version')}{' '}
        <select class="input" value={value} onChange={(event) => setPicked((event.target as HTMLSelectElement).value)} data-testid="gantt-baseline-version">
          <option value="">{t('gantt.baseline.none')}</option>
          {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
          {value !== '' && !versions.some((version) => version.id === value) ? <option value={value}>{t('gantt.baseline.gone')}</option> : null}
        </select>
      </label>
    </Dialog>
  );
}

/** The preview of a drag: what changes on the item and, downstream, the dates a calculation from the new date would replace. One gesture when applied. */
export function DragDialog({ plan, onClose }: { plan: DragPlan; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [cascade, setCascade] = useState(true);
  const apply = (): void => {
    const done = applyDrag(servicesOf(app), plan, cascade && plan.downstream.length > 0, t('gantt.gesture.drag', { item: plan.label }));
    onClose();
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(t('gantt.drag.done', { count: done.value.written }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const none = t('gantt.drag.none');
  const changes = Object.keys(plan.patch).length > 0;
  const downstreamColumns: GridColumn<DownstreamRow>[] = [
    { id: 'line', title: t('gantt.col.line'), kind: 'text', width: 200, value: (row) => row.line },
    { id: 'item', title: t('gantt.col.item'), kind: 'text', width: 220, value: (row) => row.label },
    { id: 'old', title: t('gantt.drag.old'), kind: 'text', width: 120, value: (row) => row.oldDate ?? none },
    { id: 'new', title: t('gantt.drag.new'), kind: 'text', width: 120, value: (row) => row.newDate },
    { id: 'shift', title: t('gantt.drag.shift'), kind: 'number', width: 90, value: (row) => row.shift, text: (row) => (row.shift === null ? '' : row.shift > 0 ? `+${row.shift}` : String(row.shift)) },
  ];
  return (
    <Dialog
      title={t('gantt.drag.title')} level="question" onClose={onClose} wide testId="gantt-drag"
      footer={<>
        <Button onClick={onClose} data-testid="gantt-drag-cancel">{t('gantt.drag.cancel')}</Button>
        <Button variant="primary" onClick={apply} disabled={!changes && plan.downstream.length === 0} data-testid="gantt-drag-apply"><span data-autofocus>{t('gantt.drag.apply')}</span></Button>
      </>}
    >
      <p><strong>{t('gantt.drag.item', { item: plan.label })}</strong></p>
      {changes ? (
        <ul data-testid="gantt-drag-item">
          {plan.from.end !== plan.to.end ? <li>{t('gantt.drag.end', { from: plan.from.end, to: plan.to.end })}</li> : null}
          {plan.from.start !== plan.to.start ? <li>{t('gantt.drag.start', { from: plan.from.start ?? none, to: plan.to.start ?? none })}</li> : null}
        </ul>
      ) : <p>{t('gantt.drag.unchanged')}</p>}
      {plan.note !== '' ? <p data-testid="gantt-drag-note">{plan.note}</p> : null}
      {plan.downstream.length === 0 && plan.note === '' ? <p data-testid="gantt-drag-none">{t('gantt.drag.noDownstream')}</p> : null}
      {plan.downstream.length > 0 ? <>
        <p>{t('gantt.drag.downstream', { count: plan.downstream.length })}</p>
        {/* The dates a calculation would replace are a table like another (principle B): sorted, filtered, searched, copied, exported. */}
        <DataGrid<DownstreamRow>
          testId="gantt-drag-rows" label={t('gantt.drag.title')} columns={downstreamColumns} rows={plan.downstream} rowId={(row) => row.itemId}
          selectable={false} embedded={{ maxRows: 8 }} stateKey="gantt.drag" features={{ fill: false }}
        />
        <label class="gantt__check"><input type="checkbox" checked={cascade} onChange={(event) => setCascade(checked(event))} data-testid="gantt-drag-cascade" /> {t('gantt.drag.cascade')}</label>
      </> : null}
    </Dialog>
  );
}
