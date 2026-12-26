// The commands of the templates: the templates of the projects (follow,
// preview, apply to one or to all), a project saved as a template, a project
// created from one, a generation template copied with its items. Each is offered only when the pack has what it needs.
import type { Command } from '../../../application/commands';
import { duplicateTemplate } from '../../../application/templates/phase-templates';
import { projectTemplateOptions } from '../../../application/templates/project-templates';
import { stepChoices, stepOptions } from '../../../application/templates/step-catalogue';
import { contextOf } from '../../../application/work/context';
import type { App } from '../../shell/app-model';
import { projectChoices, stepNoun } from './projects';
import { templateUi } from './state';

export function templateCommands(app: App): Command[] {
  const generation = (): boolean => contextOf(app.ws)?.options.templates !== undefined;
  const models = (): boolean => projectTemplateOptions(app.ws) !== undefined;
  const templates = (): string | undefined => contextOf(app.ws)?.options.templates?.entity;
  /** The one template selected in a list, when the selection is of the templates of the pack. */
  const selected = (selection: { entity: string; ids: string[] } | undefined): string | undefined =>
    (selection && selection.entity === templates() && selection.ids.length === 1 ? selection.ids[0] : undefined);
  return [
    {
      // F-CFG-20: "Start From: Copy of <name>": a new template with the items of the one selected.
      id: 'templates.duplicate', label: () => app.t('templates.guide.duplicate'), writes: true, group: 'templates', hidden: !generation(),
      enabled: (c) => (selected(c.selection) ? true : app.t('templates.guide.duplicate.select')),
      run: (c) => {
        const id = selected(c.selection);
        if (!id) return;
        const done = duplicateTemplate(app.ws, id, app.t('templates.guide.duplicate'));
        if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
        app.openRecord(templates()!, done.value.id);
      },
    },
    { id: 'templates.guide', label: () => app.t('templates.guide.open'), writes: false, group: 'templates', hidden: !generation(), run: () => { templateUi.set({ guide: true }); } },
    {
      id: 'templates.saveProject', label: () => app.t('templates.project.save'), writes: true, group: 'templates', hidden: !models(),
      // Without a project shown, the window asks which one.
      enabled: () => (projectChoices(app).length > 0 ? true : app.t('templates.project.noProject')),
      run: (c) => { templateUi.set({ save: { projectId: c.project ?? app.currentProject() ?? undefined } }); },
    },
    {
      id: 'project.fromTemplate', label: () => app.t('templates.project.create'), writes: true, group: 'templates', hidden: !models(),
      run: (c) => { templateUi.set({ create: { templateId: typeof c.args?.templateId === 'string' ? c.args.templateId : undefined } }); },
    },
    {
      id: 'templates.addSteps', label: () => app.t('templates.steps.add', stepNoun(app)), writes: true, group: 'templates', available: () => stepOptions(app.ws) !== undefined,
      enabled: () => (projectChoices(app).length === 0 ? app.t('templates.project.noProject') : stepChoices(app.ws, null).length === 0 ? app.t('templates.steps.none', stepNoun(app)) : true),
      run: (c) => {
        const picked = c.selection && c.selection.entity === stepOptions(app.ws)?.entity ? c.selection.ids : undefined;
        templateUi.set({ steps: { projectId: c.project ?? app.currentProject() ?? undefined, ...(picked && picked.length > 0 ? { stepIds: picked } : {}) } });
      },
    },
  ];
}
