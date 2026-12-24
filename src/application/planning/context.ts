// The planning reads the workspace through the context of the work rules and
// its own options (`features.planning`, as the workspace changed them). Built
// on demand: the configuration may change while the application runs.
import type { Reader } from '../../domain/model/reading';
import { sayPlan, type PlanCode, type PlanMessage } from '../../domain/planning/messages';
import { PLANNING_FEATURE, readPlanningOptions, type PlanningOptions } from '../../domain/planning/options';
import { readBook, type PlanBook } from '../../domain/planning/reading';
import { toSerial } from '../../domain/util/dates';
import type { KernelServices } from '../ports/services';
import { contextOf, todayOf } from '../work/context';

export type PlanningServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

/** The planning options of the workspace: those of the pack, as changed in the application. */
export function planningOptions(services: Pick<KernelServices, 'config'>): PlanningOptions {
  return readPlanningOptions(services.config.feature<unknown>(PLANNING_FEATURE));
}

/** One read of the workspace for a calculation; undefined when the pack has no work items. */
export function bookOf(services: PlanningServices, reader: Reader = services.store): PlanBook | undefined {
  const ctx = contextOf(services, reader);
  return ctx ? readBook(ctx, planningOptions(services)) : undefined;
}

/** Today as a day serial (the pack may name a setting that replaces the clock). */
export function todaySerial(services: PlanningServices, book: PlanBook): number {
  return toSerial(todayOf(services, book.ctx));
}

const KEY = (code: PlanCode): string => `plan.${code}`;

/** Says a message of the planning in the language of the interface; a label of the pack words it its own way. */
export function sayer(services: Pick<KernelServices, 'i18n'>): (message: PlanMessage | null) => string {
  const { i18n } = services;
  const say = (message: PlanMessage | null): string => {
    if (!message) return '';
    if (!i18n.has(KEY(message.code))) return sayPlan(message);
    const params: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(message.params ?? {})) params[name] = typeof value === 'object' ? say(value) : value;
    return i18n.t(KEY(message.code), params);
  };
  return say;
}
