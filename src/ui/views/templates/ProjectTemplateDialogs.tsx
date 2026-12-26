// Project templates (generic pack): "Save as template…" keeps a project as a
// model; "New project from a template…" creates a project with its phases,
// tasks, gates and links, moved to the start date given. One gesture each.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { createFromTemplate, projectTemplateOptions, saveAsTemplate, templateCounts } from '../../../application/templates/project-templates';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DateInput, TextInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { GuideDialog } from './GuideDialog';
import { projectChoices } from './projects';
import { templateUi } from './state';
import { StepsDialog } from './StepsDialog';
import { nounOf } from '../../../domain/records';

export function TemplateOverlays(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => templateUi.subscribe(() => redraw((n) => n + 1)), []);
  const state = templateUi.get();
  const close = (): void => templateUi.set({});
  if (state.guide) return <GuideDialog onClose={close} />;
  if (state.steps) return <StepsDialog {...state.steps} onClose={close} />;
  if (state.save) return <SaveDialog projectId={state.save.projectId} onClose={close} />;
  return state.create ? <CreateDialog templateId={state.create.templateId} onClose={close} /> : null;
}

/** "2 phases, 5 tâches, 1 gate": what a template holds, in the names of the pack. */
function contentText(app: App, counts: Record<string, number>): string {
  const parts = Object.entries(counts).filter(([, count]) => count > 0).map(([entity, count]) => {
    const def = app.ws.store.entityDef(entity);
    const label = count === 1 ? def?.label : def?.labelPlural;
    return `${count} ${label ? nounOf(label) : entity}`;
  });
  return parts.length > 0 ? parts.join(', ') : app.t('templates.project.nothing');
}

function SaveDialog({ projectId: shown, onClose }: { projectId?: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const options = projectTemplateOptions(ws);
  const projects = projectChoices(app);
  const [projectId, setProject] = useState(shown ?? (projects.length === 1 ? projects[0]!.value : ''));
  const title = projects.find((choice) => choice.value === projectId)?.label ?? '';
  // The template takes the name of the project until one is typed.
  const [typed, setName] = useState<string | null>(null);
  const name = typed ?? title;
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  if (!options) return null;
  const save = (): void => {
    const done = saveAsTemplate(ws, projectId, name, t('templates.project.gesture.save'), description);
    if (!done.ok) { setError(app.say(done.refusal)); return; }
    app.notifier.note(t('templates.project.saved', { name: name.trim(), content: contentText(app, templateCounts(ws, done.value.id)) }));
    onClose();
  };
  return (
    <Dialog
      title={title === '' ? t('templates.project.save') : t('templates.project.saveTitle', { project: title })} onClose={onClose} testId="template-save"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={save} disabled={projectId === ''} data-testid="template-save-ok">{t('kit.ok')}</Button></>}
    >
      <p class="dialog__text">{t('templates.project.intro')}</p>
      {shown ? null : (
        <Field id="template-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} required>
          <Select id="template-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} choices={projects} value={projectId || null} onChange={(value) => { setProject(value ?? ''); setError(''); }} />
        </Field>
      )}
      <Field id="template-name" label={t('templates.project.name')} required error={error || undefined}>
        <TextInput id="template-name" value={name} onInput={(next) => { setName(next); setError(''); }} required autoFocus invalid={error !== ''} />
      </Field>
      <Field id="template-description" label={t('templates.project.description')}>
        <TextInput id="template-description" value={description} onInput={setDescription} />
      </Field>
    </Dialog>
  );
}

function CreateDialog({ templateId, onClose }: { templateId?: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const options = projectTemplateOptions(ws);
  const templates = options ? ws.store.table(options.entity).all() : [];
  // The template kept last comes first to mind.
  const [chosen, setChosen] = useState<string | null>(templateId ?? templates[templates.length - 1]?.id ?? null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [start, setStart] = useState(ws.clock().slice(0, 10));
  const [error, setError] = useState('');
  if (!options) return null;
  const def = ws.store.entityDef(options.project.entity);
  const create = (): void => {
    if (!chosen) return;
    const date = start.trim() === '' ? null : parseDateEntry(start.trim());
    const typed = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== '').map(([key, value]) => [key, value.trim()]));
    const done = createFromTemplate(ws, { templateId: chosen, values: typed, start: date ?? null }, t('templates.project.gesture.create'));
    if (!done.ok) { setError(app.say(done.refusal)); return; }
    const name = String(templates.find((template) => template.id === chosen)?.[options.fields.name] ?? chosen);
    app.notifier.note(t('templates.project.created', { project: String(done.value.project[def?.titleField ?? 'id'] ?? done.value.project.id), name, content: contentText(app, done.value.counts) }));
    onClose();
    app.navigate({ page: 'project', projectId: done.value.project.id });
  };
  return (
    <Dialog
      title={t('templates.project.createTitle')} onClose={onClose} testId="template-create"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={create} disabled={!chosen} data-testid="template-create-ok">{t('templates.project.use')}</Button></>}
    >
      {templates.length === 0 ? <p class="dialog__text">{t('templates.project.none')}</p> : (
        <>
          {error !== '' ? <p class="dialog__text dialog__text--error" role="alert" data-testid="template-create-error">{error}</p> : null}
          <Field id="template-pick" label={t('templates.project.template')} required help={chosen ? t('templates.project.holds', { content: contentText(app, templateCounts(ws, chosen)) }) : undefined}>
            <Select id="template-pick" label={t('templates.project.template')} choices={templates.map((template) => ({ value: template.id, label: String(template[options.fields.name] ?? template.id) }))} value={chosen} onChange={setChosen} />
          </Field>
          {options.project.naming.map((key, index) => {
            const field = def?.fields.find((candidate) => candidate.key === key);
            return (
              <Field key={key} id={`template-field-${key}`} label={field?.label ?? key} required={field?.required}>
                <TextInput id={`template-field-${key}`} value={values[key] ?? ''} onInput={(next) => { setValues({ ...values, [key]: next }); setError(''); }} autoFocus={index === 0} />
              </Field>
            );
          })}
          <Field id="template-start" label={t('templates.project.start')} help={t('templates.project.startHelp')}>
            <DateInput id="template-start" value={start} onInput={setStart} />
          </Field>
        </>
      )}
    </Dialog>
  );
}
