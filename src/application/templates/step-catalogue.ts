// The steps kept on their own (the phase templates of the generic pack), added
// to a project: the ones picked, in the order of the list, one after the other
// from the date given, each as long as its usual duration in the calendar of
// the planning. ONE gesture: one undo takes them all back.
import { refusal, refused, type Rec, type Result } from '../../domain/model/records';
import { calendarOf } from '../../domain/planning/calendar';
import { PLANNING_FEATURE } from '../../domain/planning/options';
import type { PlanningOptions } from '../../domain/planning/options';
import { isActiveRecord, nextSortValue, orderBySort, sortFieldOf } from '../../domain/records';
import type { StepCatalogueOptions } from '../../domain/templates/options';
import { addDays, fromSerial, isIsoDate, toSerial, type IsoDate } from '../../domain/util/dates';
import { clean, sameText, textOf } from '../../domain/util/text';
import type { KernelServices } from '../ports/services';
import { projectTemplateOptions } from './project-templates';

type Services = Pick<KernelServices, 'store' | 'config'>;

export interface StepChoice {
  id: string;
  name: string;
  duration: number | null;
  /** The project already has a step of this name: it is not added twice. */
  taken: boolean;
}

export const stepOptions = (services: Pick<KernelServices, 'config'>): StepCatalogueOptions | undefined => projectTemplateOptions(services)?.steps;

function stepsOf(services: Services, options: StepCatalogueOptions, projectId: string): Rec[] {
  const { target } = options;
  return services.store.table(target.entity).find(target.fields.project, projectId).filter((rec) => !services.store.isHidden(target.entity, rec.id));
}

/** The steps offered to a project, in the order of their list. */
export function stepChoices(services: Services, projectId: string | null): StepChoice[] {
  const options = stepOptions(services);
  const def = options ? services.store.entityDef(options.entity) : undefined;
  if (!options || !def) return [];
  const names = projectId ? stepsOf(services, options, projectId).map((rec) => textOf(rec[options.target.fields.name])) : [];
  const living = services.store.table(options.entity).all().filter((rec) => !services.store.isHidden(options.entity, rec.id) && isActiveRecord(def, rec));
  return orderBySort(living, sortFieldOf(def)?.key).map((rec) => {
    const name = textOf(rec[options.fields.name]);
    const duration = options.fields.duration ? rec[options.fields.duration] : null;
    return { id: rec.id, name, duration: typeof duration === 'number' && duration > 0 ? duration : null, taken: names.some((other) => sameText(other, name)) };
  });
}

/** Where the steps added start when nothing is said: after the last one of the project, else on its first day, else today. */
export function stepsStart(services: Services, projectId: string, today: IsoDate): IsoDate {
  const options = stepOptions(services);
  const project = projectTemplateOptions(services)?.project;
  const ends = options?.target.fields.end ? stepsOf(services, options, projectId).map((rec) => rec[options.target.fields.end!]).filter(isIsoDate) : [];
  if (ends.length > 0) return addDays(ends.sort()[ends.length - 1]!, 1);
  const start = project?.start ? services.store.table(project.entity).get(projectId)?.[project.start] : undefined;
  return isIsoDate(start) ? start : today;
}

/** Adds the steps picked to the project; the ones it already has are left out. */
export function addSteps(services: Services, input: { projectId: string; stepIds: readonly string[]; start: IsoDate | null }, label: string): Result<Rec[]> {
  const options = stepOptions(services);
  if (!options) return refused(refusal('TEMPLATES_NONE', 'This workspace has no project templates.'));
  const picked = stepChoices(services, input.projectId).filter((step) => input.stepIds.includes(step.id) && !step.taken);
  if (picked.length === 0) return refused(refusal('TEMPLATES_NO_STEP', 'Pick at least one step the project does not have yet.'));
  const { target, fields } = options;
  const days = calendarOf(services.config.feature<PlanningOptions>(PLANNING_FEATURE)?.calendar);
  const firstDay = (serial: number): number => (days.isWorking(serial) ? serial : days.add(serial, 1));
  return services.store.tryTx({ label, command: 'templates.addSteps' }, (w) => {
    let next = input.start ? firstDay(toSerial(input.start)) : null;
    let sort = target.fields.sort ? nextSortValue(stepsOf(services, options, input.projectId), target.fields.sort) : 0;
    return picked.map((step) => {
      const values: Record<string, unknown> = { [target.fields.project]: input.projectId, [target.fields.name]: step.name };
      const notes = fields.notes ? clean(textOf(w.table(options.entity).get(step.id)?.[fields.notes])) : '';
      if (target.fields.notes && notes !== '') values[target.fields.notes] = notes;
      if (target.fields.sort) { values[target.fields.sort] = sort; sort = nextSortValue([{ [target.fields.sort]: sort } as unknown as Rec], target.fields.sort); }
      if (next !== null && target.fields.start) values[target.fields.start] = fromSerial(next);
      if (next !== null && step.duration !== null) {
        const last = days.add(next, step.duration - 1);
        if (target.fields.end) values[target.fields.end] = fromSerial(last);
        next = days.add(last, 1);
      } else if (step.duration === null) next = null;
      return w.insert(target.entity, values);
    });
  });
}
