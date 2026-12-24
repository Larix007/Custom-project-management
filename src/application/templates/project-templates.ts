// Projects kept as models (the generic pack): "save this project as a model"
// and "create a project from a model" with its phases, tasks, gates and links.
// Each one is ONE gesture: one undo takes the whole project back.
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import { PROJECT_TEMPLATES_FEATURE, readProjectTemplateOptions, type ProjectTemplateOptions } from '../../domain/templates/options';
import { captureProject, contentCounts, isTemplateContent, projectDates, recordValues, type TemplateContent } from '../../domain/templates/project-template';
import type { IsoDate } from '../../domain/util/dates';
import { clean } from '../../domain/util/text';
import type { KernelServices } from '../ports/services';

type Services = Pick<KernelServices, 'store' | 'config'>;

export const projectTemplateOptions = (services: Pick<KernelServices, 'config'>): ProjectTemplateOptions | undefined =>
  readProjectTemplateOptions(services.config.feature<unknown>(PROJECT_TEMPLATES_FEATURE));

const NONE = refusal('TEMPLATES_NONE', 'This workspace has no project templates.');

/** The content of a stored model; undefined when it holds none. */
export function contentOf(services: Services, templateId: string): TemplateContent | undefined {
  const options = projectTemplateOptions(services);
  const content = options ? services.store.table(options.entity).get(templateId)?.[options.fields.content] : undefined;
  return isTemplateContent(content) ? content : undefined;
}
export const templateCounts = (services: Services, templateId: string): Record<string, number> => contentCounts(contentOf(services, templateId));

/** Keeps a project as a model, under a name. */
export function saveAsTemplate(services: Services, projectId: string, name: string, label: string, description = ''): Result<Rec> {
  const options = projectTemplateOptions(services);
  if (!options) return refused(NONE);
  const { store } = services;
  const project = store.table(options.project.entity).get(projectId);
  if (!project || store.isHidden(options.project.entity, projectId)) return refused(refusal('TEMPLATES_PROJECT_GONE', 'This project no longer exists.'));
  if (clean(name) === '') return refused(refusal('TEMPLATES_NAME', 'A template needs a name.'));
  const records = new Map<string, Rec[]>();
  for (const part of options.parts) {
    const living = (field: string, ids: readonly string[]): Rec[] => ids.flatMap((id) => store.table(part.entity).find(field, id)).filter((rec) => !store.isHidden(part.entity, rec.id));
    records.set(part.entity, part.project ? living(part.project, [projectId]) : part.parent ? living(part.parent.field, (records.get(part.parent.entity) ?? []).map((rec) => rec.id)) : []);
  }
  // A model carries what is typed, not what is computed from it.
  const fieldsOf = (entity: string): string[] => (store.entityDef(entity)?.fields ?? []).filter((field) => !field.derived && field.kind !== 'timestamp' && field.kind !== 'user').map((field) => field.key);
  const content = captureProject(options, project, records, fieldsOf);
  const values: Record<string, unknown> = { [options.fields.name]: clean(name), [options.fields.content]: content };
  if (options.fields.description && clean(description) !== '') values[options.fields.description] = clean(description);
  return store.tryTx({ label, command: 'templates.saveProject' }, (w) => w.insert(options.entity, values));
}

export interface FromTemplate {
  templateId: string;
  /** The fields asked for the new project (its name, its code). */
  values: Record<string, unknown>;
  start: IsoDate | null;
}
export interface Created { project: Rec; counts: Record<string, number> }

/** Creates a project from a model: the project, then each record of the model, its dates moved to the new start, its links rebuilt. */
export function createFromTemplate(services: Services, input: FromTemplate, label: string): Result<Created> {
  const options = projectTemplateOptions(services);
  const content = contentOf(services, input.templateId);
  if (!options) return refused(NONE);
  if (!content) return refused(refusal('TEMPLATES_EMPTY', 'This template holds nothing to create a project from.'));
  return services.store.tryTx({ label, command: 'templates.createProject' }, (w) => {
    const project = w.insert(options.project.entity, { ...content.project, ...input.values, ...projectDates(options, content, input.start) });
    const ids = new Map<string, string>();
    const later: { entity: string; id: string; patch: Record<string, unknown> }[] = [];
    const counts: Record<string, number> = {};
    for (const part of options.parts) {
      const records = content.parts.find((candidate) => candidate.entity === part.entity)?.records ?? [];
      for (const record of records) {
        const values = recordValues(record, input.start);
        if (part.project) values[part.project] = project.id;
        const patch: Record<string, unknown> = {};
        for (const [field, target] of Object.entries(record.refs)) {
          // A link to a record already created is written now; the others once everything exists (predecessors).
          if (Array.isArray(target)) patch[field] = target;
          else if (ids.has(target)) values[field] = ids.get(target);
          else patch[field] = target;
        }
        if (part.parent && values[part.parent.field] === undefined) continue;
        const made = w.insert(part.entity, values);
        ids.set(record.key, made.id);
        counts[part.entity] = (counts[part.entity] ?? 0) + 1;
        if (Object.keys(patch).length > 0) later.push({ entity: part.entity, id: made.id, patch });
      }
    }
    for (const entry of later) {
      const patch: Record<string, unknown> = {};
      for (const [field, target] of Object.entries(entry.patch)) {
        const resolved = Array.isArray(target) ? target.map((key) => ids.get(key as string)).filter((id): id is string => id !== undefined) : ids.get(target as string);
        if (Array.isArray(resolved) ? resolved.length > 0 : resolved !== undefined) patch[field] = resolved;
      }
      if (Object.keys(patch).length > 0) w.update(entry.entity, entry.id, patch);
    }
    return { project, counts };
  });
}
