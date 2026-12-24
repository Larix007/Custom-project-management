// The options of the planning are configuration the user edits in the
// application (C-PLN-10, C-PLN-11, C-PLN-13..15): the calendar (calendar days,
// or a working week and its days off), the modes offered, the number of passes,
// the critical threshold. One change = one gesture of the history, kept with
// the workspace over what the pack delivers.
import { ok, refused, type Result } from '../../domain/model/records';
import type { CalendarOptions } from '../../domain/planning/calendar';
import type { PlanMode } from '../../domain/planning/lines';
import { msg, type PlanMessage } from '../../domain/planning/messages';
import { PLANNING_FEATURE, type BaselineOptions, type PlanningOptions } from '../../domain/planning/options';
import { parseDate } from '../../domain/util/dates';
import { planningOptions, type PlanningServices } from './context';
import { planRefusal } from './plan';

export const OPTIONS_COMMAND = 'planning.options';

export interface OptionsPatch {
  calendar?: CalendarOptions;
  modes?: PlanMode[];
  maxPasses?: number;
  criticalFloat?: number;
  /** Days an item without a lead time takes; null: such an item cannot be dated. */
  emptyLeadTime?: number | null;
  /** How many days before its end an open item reads "near". */
  nearDays?: number;
  /** What a baseline requires besides nothing: its name, its reason, who approved it. */
  baselineRequired?: BaselineOptions['required'];
}

const whole = (value: number, min: number): boolean => Number.isInteger(value) && value >= min;

function problemOf(patch: OptionsPatch): PlanMessage | null {
  const { calendar } = patch;
  if (calendar) {
    const week = [...new Set(calendar.week)].filter((day) => whole(day, 1) && day <= 7);
    if (calendar.mode === 'working' && week.length === 0) return msg('OPT_WEEK');
    const wrong = calendar.holidays.find((day) => parseDate(day) !== day);
    if (wrong !== undefined) return msg('OPT_HOLIDAY', { value: String(wrong) });
  }
  if (patch.modes && patch.modes.length === 0) return msg('OPT_MODES');
  if (patch.maxPasses !== undefined && !whole(patch.maxPasses, 1)) return msg('OPT_NUMBER', { name: 'maxPasses', min: 1 });
  if (patch.criticalFloat !== undefined && !whole(patch.criticalFloat, 0)) return msg('OPT_NUMBER', { name: 'criticalFloat', min: 0 });
  if (patch.emptyLeadTime !== undefined && patch.emptyLeadTime !== null && !whole(patch.emptyLeadTime, 0)) return msg('OPT_NUMBER', { name: 'emptyLeadTime', min: 0 });
  if (patch.nearDays !== undefined && !whole(patch.nearDays, 0)) return msg('OPT_NUMBER', { name: 'nearDays', min: 0 });
  return null;
}

/** Changes the options of the planning; refused whole when a value cannot be used. Every screen reads the new ones at once. */
export function updatePlanningOptions(services: PlanningServices, patch: OptionsPatch, label = 'Planning options'): Result<PlanningOptions> {
  const problem = problemOf(patch);
  if (problem) return refused(planRefusal(services, problem));
  const current = planningOptions(services);
  // An override replaces a whole option (one level deep): each one is written complete.
  const change: Record<string, unknown> = {};
  if (patch.calendar) {
    change.calendar = {
      mode: patch.calendar.mode, week: [...new Set(patch.calendar.week)].sort((a, b) => a - b), holidays: [...new Set(patch.calendar.holidays)].sort(),
    };
  }
  if (patch.modes) change.modes = [...new Set(patch.modes)];
  if (patch.maxPasses !== undefined) change.maxPasses = patch.maxPasses;
  if (patch.criticalFloat !== undefined) change.criticalFloat = patch.criticalFloat;
  if (patch.emptyLeadTime !== undefined) change.emptyLeadTime = patch.emptyLeadTime ?? -1;
  if (patch.nearDays !== undefined) change.gantt = { ...current.gantt, nearDays: patch.nearDays };
  if (patch.baselineRequired && current.baselines) change.baselines = { ...current.baselines, required: [...new Set(patch.baselineRequired)] };
  const saved = services.config.updateOverrides((draft) => {
    const features = (draft.features ?? {}) as Record<string, Record<string, unknown>>;
    draft.features = { ...features, [PLANNING_FEATURE]: { ...features[PLANNING_FEATURE], ...change } };
  }, { label, command: OPTIONS_COMMAND });
  return saved.ok ? ok(planningOptions(services)) : saved;
}
