// The commands of the imports: open the wizard (F-IMP-01), edit the profiles (F-IMP-02), and, for each
// structured import of the pack, import a file step by step (F-IMP-04) or open a folder again (F-IMP-13).
import type { Command, Ctx } from '../../../application/commands';
import { estimateSpecs } from '../../../application/imports/estimate';
import { estimateSay } from '../../../application/imports/estimate-world';
import type { EstimateImportSpec } from '../../../domain/imports/estimate-spec';
import type { App } from '../../shell/app-model';
import { importUi, servicesOf } from './state';

/** The number of the project a command is asked on (the record of a line), when it is one of the projects of the spec. */
function projectOf(app: App, spec: EstimateImportSpec, ctx: Ctx): string | undefined {
  const { entity, number } = spec.model.project;
  const ids = ctx.args?.entity === entity && Array.isArray(ctx.args.ids) ? (ctx.args.ids as unknown[]) : [];
  const rec = typeof ids[0] === 'string' ? app.ws.store.table(entity).get(ids[0]) : undefined;
  const text = rec ? String(rec[number] ?? '').trim() : '';
  return text === '' ? undefined : text;
}

export function importCommands(app: App): Command[] {
  return [
    { id: 'imports.open', label: () => app.t('imports.command.open'), writes: true, group: 'workspace', run: () => { importUi.set({ wizard: {} }); } },
    { id: 'imports.profiles', label: () => app.t('imports.command.profiles'), writes: true, group: 'workspace', run: () => { importUi.set({ profiles: true }); } },
    ...estimateSpecs(app.ws.config).flatMap((spec): Command[] => [
      {
        // R-CFG-45: asked on a project (a line of the setup guide), the import opens with that project chosen.
        id: `imports.estimate.${spec.id}`, label: () => app.t('imports.estimate.command', { label: spec.label }), writes: true, group: 'workspace',
        run: (ctx) => { importUi.set({ estimate: { specId: spec.id, project: projectOf(app, spec, ctx) } }); },
      },
      {
        // R-CFG-45: asked on the file of a project (`args.part`), that folder is opened again at once.
        id: `imports.estimate.${spec.id}.edit`, label: () => estimateSay(servicesOf(app), spec)('EST_WIZ_EDIT_COMMAND', { label: spec.label }), writes: true, group: 'workspace',
        run: (ctx) => {
          const project = projectOf(app, spec, ctx);
          const folder = typeof ctx.args?.part === 'string' ? ctx.args.part : '';
          importUi.set({ estimate: { specId: spec.id, edit: true, ...(project && folder !== '' ? { project, folder } : {}) } });
        },
      },
    ]),
  ];
}
