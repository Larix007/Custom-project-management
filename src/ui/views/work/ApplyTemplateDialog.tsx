// F-SCH-38 (Ref_Phases.ApplyToProject, ChooseProject): a template applied to a
// project, both chosen here. The project follows the template from then on and
// receives what it lacks, in one gesture; a project that follows another one is
// asked about first. The report says what was created.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { applicationText, applyChoices, applyTemplate } from '../../../application/work/templates';
import { contextOf } from '../../../application/work/context';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { Select } from '../../kit/Select';
import { useApp } from '../../shell/app-context';

export function ApplyTemplateDialog({ templateId, projectId, onClose }: { templateId?: string; projectId?: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { templates, projects } = applyChoices(app.ws);
  const followedBy = (id: string): string => projects.find((project) => project.id === id)?.followed ?? '';
  const nameOf = (id: string): string => templates.find((template) => template.id === id)?.name ?? id;
  const [project, setProject] = useState(projects.some((one) => one.id === projectId) ? projectId! : '');
  const [template, setTemplate] = useState(templateId ?? followedBy(project));
  const root = contextOf(app.ws)?.levels[0];
  const level = app.ws.store.entityDef(root?.entity ?? '')?.label ?? root?.label ?? '';
  const chosen = templates.some((one) => one.id === template) && project !== '';

  const apply = async (): Promise<void> => {
    const followed = followedBy(project);
    if (followed !== '' && followed !== template && !(await app.notifier.confirm(t('work.applyTemplate.replace', { old: nameOf(followed), new: nameOf(template) }), { title: t('work.applyTemplate.ask') }))) return;
    const done = applyTemplate(app.ws, { projectId: project, templateId: template });
    onClose();
    if (!done.ok) { void app.notifier.inform(app.say(done.refusal), { level: 'warning' }); return; }
    void app.notifier.report(t('work.applyTemplate.title'), applicationText(app.ws, done.value));
  };
  const pick = (id: string): void => {
    setProject(id);
    // The template the project follows is proposed as long as the user chose none.
    if (template === '') setTemplate(followedBy(id));
  };

  return (
    <Dialog
      title={t('work.applyTemplate.ask')} onClose={onClose} testId="work-apply-template"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={() => void apply()} disabled={!chosen} data-testid="work-apply-template-ok">{t('work.applyTemplate.apply')}</Button></>}
    >
      <Field id="work-apply-template-template" label={t('work.applyTemplate.template')}>
        <Select id="work-apply-template-template" label={t('work.applyTemplate.template')} placeholder={t('work.applyTemplate.choose')} value={template} onChange={(id) => setTemplate(id ?? '')} choices={templates.map((one) => ({ value: one.id, label: one.name }))} />
      </Field>
      <Field id="work-apply-template-project" label={level}>
        <Select id="work-apply-template-project" label={level} placeholder={t('work.applyTemplate.choose')} value={project} onChange={(id) => pick(id ?? '')} choices={projects.map((one) => ({ value: one.id, label: one.label }))} />
      </Field>
      <p class="muted">{t('work.applyTemplate.note')}</p>
    </Dialog>
  );
}
