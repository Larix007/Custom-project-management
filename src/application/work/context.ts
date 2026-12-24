// The work rules read the workspace through one context: the store, the
// options of the pack as the workspace changed them, the levels, the lists,
// the settings, and today's date. Built on demand: the configuration may
// change while the application runs.
import type { Reader } from '../../domain/model/reading';
import { today, type IsoDate } from '../../domain/util/dates';
import { workContext, workToday, type WorkContext } from '../../domain/work/model';
import { readWorkOptions, WORK_FEATURE, type WorkOptions } from '../../domain/work/options';
import type { KernelServices } from '../ports/services';

export type WorkServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user'>;

/** The work options of the workspace: those of the pack, as changed in the application. Undefined when the pack has no work items. */
export function workOptions(services: Pick<KernelServices, 'config'>): WorkOptions | undefined {
  return readWorkOptions(services.config.feature<unknown>(WORK_FEATURE));
}

/** The context of the rules, reading through `reader` (the store, or the writer of a transaction). */
export function contextOf(services: WorkServices, reader: Reader = services.store): WorkContext | undefined {
  const options = workOptions(services);
  return options ? workContext(reader, options, services.config.pack().levels, services.lists, services.settings) : undefined;
}

/** Today as the rules read it (the pack may name a setting that replaces the clock). */
export function todayOf(services: WorkServices, ctx: Pick<WorkContext, 'options' | 'settings'>): IsoDate {
  return workToday(ctx, today(services.clock));
}

/** The gesture command a form sets when the status it writes is the user's explicit choice (R-SCH-90 does not reopen then). */
export const FORM_COMMAND = 'work.form';
