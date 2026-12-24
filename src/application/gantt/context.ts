// The Gantt chart reads the workspace through the services of the planning and
// its own options (`features.gantt`, as the workspace changed them). Built on
// demand: the configuration may change while the application runs.
import { GANTT_FEATURE, readGanttOptions, type GanttOptions } from '../../domain/gantt/options';
import type { Say } from '../../domain/gantt/texts';
import { refusal, type Refusal } from '../../domain/model/records';
import { fillTemplate } from '../../domain/util/text';
import type { KernelServices } from '../ports/services';
import type { PlanningServices } from '../planning/context';

export type GanttServices = PlanningServices;

/** The options of the chart: those of the pack, as changed in the application. */
export function ganttOptions(services: Pick<KernelServices, 'config'>): GanttOptions {
  return readGanttOptions(services.config.feature<unknown>(GANTT_FEATURE));
}

/** Says a text of the chart in the language of the interface (a label of the pack words it its own way). */
export const sayOf = (services: Pick<KernelServices, 'i18n'>): Say => (key, params) => services.i18n.t(key, params);

/** What the chart refuses, in English; `refusal.<code>` says it in the language of the interface. */
export const GANTT_REFUSALS = {
  GANTT_NO_ITEM: 'This item no longer exists.',
  GANTT_CLOSED: 'A closed item is not moved on the chart: reopen it first.',
  GANTT_NO_DATE: 'This item has no end date: give it one in its form first.',
  GANTT_NO_LEAD: 'The start of this item cannot be changed here: its duration is not a field of the item.',
  GANTT_SAME_ITEM: 'An item cannot follow itself.',
  GANTT_LINK_EXISTS: '{to} already follows {from}.',
  GANTT_LINK_LOOP: 'This link would close a loop: {from} already follows {to}.',
  GANTT_LINK_NONE: 'The items of this workspace carry no predecessors.',
  GANTT_LINK_ABSENT: '{to} does not follow {from} by a link of its own.',
  GANTT_LEVELS: 'Tick at least one of the levels of rows.',
  GANTT_OPTION: 'The value of {name} cannot be used: {value}.',
  GANTT_SCOPE_PROJECT: 'The project {project} is not in the project list: it cannot be the scope of the chart.',
  GANTT_BASELINE_KEY: "The choice could not be kept for project {project}: its number holds a ';' or '=' character.",
} as const;
export type GanttCode = keyof typeof GANTT_REFUSALS;

export const ganttRefusal = (code: GanttCode, params: Record<string, unknown> = {}): Refusal => refusal(code, fillTemplate(GANTT_REFUSALS[code], params), { params });
