// What a Gantt chart says of itself, pure (port of InfoLine and LegendText of
// Dom_GanttBar and of NoteText of Dom_GanttBaseline, R-PLN-51, R-PLN-53). The
// sentences are texts of the interface (a pack words them its own way): these
// functions only say which ones, in which order.
import type { Scale } from './axis';

/** Says a text of the interface by its key. */
export type Say = (key: string, params?: Record<string, unknown>) => string;

export const INFO_SEPARATOR = '  |  ';

export interface InfoInput {
  scope: string;
  scale: Scale;
  showClosed: boolean;
  count: number;
  undated: number;
  /** The axis of a column-based drawing was cut (never on the continuous axis). */
  cut?: { columns: number };
  /** Why the critical path is not shown, when it was asked and could not be read. */
  criticalWarning: string;
  asOf: string;
  /** "yyyy-mm-dd hh:mm" of the drawing. */
  generated: string;
}

/** R-PLN-53: the information line: scope, scale, closed items, counts, warnings, dates. */
export function infoLine(input: InfoInput, say: Say): string {
  const parts = [
    say('gantt.info.scope', { scope: input.scope }),
    say(`gantt.scale.${input.scale}`),
    say(input.showClosed ? 'gantt.info.closedShown' : 'gantt.info.closedHidden'),
    input.count === 0 ? say('gantt.info.none') : `${say('gantt.info.count', { count: input.count })}${input.undated > 0 ? say('gantt.info.undated', { count: input.undated }) : ''}`,
  ];
  if (input.cut) parts.push(say('gantt.info.cut', { columns: input.cut.columns }));
  if (input.criticalWarning !== '') parts.push(say('gantt.info.noCritical', { reason: input.criticalWarning }));
  parts.push(say('gantt.info.asOf', { date: input.asOf, generated: input.generated }));
  return parts.join(INFO_SEPARATOR);
}

export interface LegendInput { nearDays: number; milestone: string; critical: string; marker: string; showsCritical: boolean; showsMarkers: boolean }

/** R-PLN-53: the legend of the states and of the symbols; the critical path and the milestones are named when they are drawn. */
export function legendText(input: LegendInput, say: Say): string {
  let text = say('gantt.legend.base', { days: input.nearDays, milestone: input.milestone });
  if (input.showsCritical) text += say('gantt.legend.critical', { critical: input.critical });
  if (input.showsMarkers) text += say('gantt.legend.markers', { marker: input.marker });
  return text;
}

/** R-PLN-51: the note of the baselines shown: one "project label" per project; nothing when none is shown or the lists do not match. */
export function baselineNote(projects: readonly string[], labels: readonly string[], say: Say): string {
  if (projects.length === 0 || projects.length !== labels.length) return '';
  const list = projects.map((project, index) => `${project} ${labels[index]}`).join('; ');
  return say(projects.length === 1 ? 'gantt.baseline.noteOne' : 'gantt.baseline.noteSeveral', { list });
}

/** R-PLN-51: widens the axis with a span of the baseline. */
export function widen(extent: { start: number; end: number } | null, start: number, end: number): { start: number; end: number } {
  return extent ? { start: Math.min(extent.start, start), end: Math.max(extent.end, end) } : { start, end };
}
