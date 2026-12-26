// "Add phases from a template…" (generic pack): the steps kept on their own,
// ticked here, are added to a project one after the other from a date. The
// ones the project already has are greyed; one gesture, one undo.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { addSteps, stepChoices, stepOptions, stepsStart } from '../../../application/templates/step-catalogue';
import { parseDateEntry, today } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DateInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { useApp } from '../../shell/app-context';
import { projectChoices, stepNoun } from './projects';

export function StepsDialog({ projectId, stepIds, onClose }: { projectId?: string; stepIds?: string[]; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const projects = useMemo(() => projectChoices(app), [app]);
  const [project, setProject] = useState<string | null>(projectId ?? (projects.length === 1 ? projects[0]!.value : null));
  const steps = useMemo(() => stepChoices(ws, project), [ws, project]);
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set(stepIds ? steps.filter((step) => !stepIds.includes(step.id)).map((step) => step.id) : []));
  // The date follows the project until one is typed.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const options = stepOptions(ws);
  if (!options) return null;
  const start = typed ?? (project ? stepsStart(ws, project, today(ws.clock)) : '');
  const picked = steps.filter((step) => !step.taken && !left.has(step.id));
  const plural = ws.store.entityDef(options.target.entity)?.labelPlural ?? '';
  const add = (): void => {
    if (!project) return;
    const date = start.trim() === '' ? null : parseDateEntry(start.trim());
    if (date === undefined) return setError(t('templates.steps.badDate'));
    const done = addSteps(ws, { projectId: project, stepIds: picked.map((step) => step.id), start: date }, t('templates.steps.gesture', stepNoun(app)));
    if (!done.ok) return setError(app.say(done.refusal));
    onClose();
  };
  return (
    <Dialog
      title={t('templates.steps.title', stepNoun(app))} onClose={onClose} testId="template-steps"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={add} disabled={!project || picked.length === 0} data-testid="template-steps-ok">{t('templates.steps.ok', { count: picked.length })}</Button></>}
    >
      {error !== '' ? <p class="dialog__text dialog__text--error" role="alert">{error}</p> : null}
      {projectId ? null : (
        <Field id="template-steps-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} required>
          <Select id="template-steps-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} choices={projects} value={project} onChange={setProject} />
        </Field>
      )}
      <fieldset class="template-steps">
        <legend>{plural}</legend>
        {steps.map((step) => (
          <label key={step.id} class={`template-steps__row${step.taken ? ' template-steps__row--taken' : ''}`}>
            <input
              type="checkbox" checked={!step.taken && !left.has(step.id)} disabled={step.taken}
              onChange={() => { const next = new Set(left); if (!next.delete(step.id)) next.add(step.id); setLeft(next); setError(''); }}
            />
            <span>{step.name}</span>
            <span class="muted">{step.taken ? t('templates.steps.taken') : step.duration ? t('templates.steps.days', { count: step.duration }) : ''}</span>
          </label>
        ))}
      </fieldset>
      <Field id="template-steps-start" label={t('templates.project.start')} help={t('templates.steps.startHelp')}>
        <DateInput id="template-steps-start" value={start} onInput={(value) => { setTyped(value); setError(''); }} />
      </Field>
    </Dialog>
  );
}
