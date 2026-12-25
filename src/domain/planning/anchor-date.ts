// R-SCH-108: a date given to the anchor of a project, and the project
// calculated from it (port of the pure parts of Sch_Dates.DateFromAnchor).
// Every open item of the anchor type receives the date. A project without an
// open item of the type starts from its COMPLETED step of the upper line: its
// date is kept, never written, and the date asked must be exactly that date.
import type { IsoDate } from '../util/dates';
import { parseDate } from '../util/dates';
import { fillTemplate, isBlank } from '../util/text';

/** The sentences of the gesture; a text `plan.anchorDate.<CODE>` of the interface or of the pack words them its own way. */
export const ANCHOR_DATE_MESSAGES = {
  NO_DATE: 'Choose the date of the anchor item.',
  PROJECT_GONE: 'The project no longer exists.',
  TYPE_GONE: "The type '{type}' no longer exists.",
  NO_START: "{project} has no open '{type}' item, nor a completed step with a date, to start from.",
  COMPLETED_KEPT: "'{type}' of {project} is completed on {date}: that date is kept. Calculate from it, or choose an open item.",
  QUESTION: '{count} end date(s) will be written in {project}: the anchor and {calculated} calculated.',
  QUESTION_COMPLETED: "{count} end date(s) will be written in {project}, calculated from '{type}' completed on {date}.",
  HEADING: 'Anchor: {type} on {date} ({count} item(s) of {project})',
  HEADING_COMPLETED: 'Start: {type} of {project}, completed on {date} (kept).',
  ANCHOR_LINE: '{label} : {old} -> {date}',
  NO_OLD_DATE: '(none)',
  DONE: '{count} end date(s) written in {project}.',
} as const;
export type AnchorDateCode = keyof typeof ANCHOR_DATE_MESSAGES;

export const anchorDateText = (code: AnchorDateCode, params: Record<string, unknown> = {}): string => fillTemplate(ANCHOR_DATE_MESSAGES[code], params);

/** A step of the upper line, as the rule reads it. */
export interface CompletedStep {
  /** Its status is the "done" one (a cancelled step is no start). */
  done: boolean;
  deleted: boolean;
  /** Kept closed by a change of level (R-SCH-58): it does not count. */
  kept: boolean;
  completedOn: unknown;
  end: unknown;
}

/**
 * R-SCH-108: the date a project without an open item of the type starts from: its completed step
 * of the upper line, by its completion date, else its end; the latest when there are several.
 */
export function completedStepDate(steps: readonly CompletedStep[]): IsoDate | null {
  let latest: IsoDate | null = null;
  for (const step of steps) {
    if (!step.done || step.deleted || step.kept) continue;
    const date = (isBlank(step.completedOn) ? null : parseDate(step.completedOn)) ?? (isBlank(step.end) ? null : parseDate(step.end));
    if (date && (latest === null || date > latest)) latest = date;
  }
  return latest;
}

/** The day asked, whatever it was typed as; null when it is not a date. */
export const anchorDay = (value: unknown): IsoDate | null => (isBlank(value) ? null : parseDate(value));
