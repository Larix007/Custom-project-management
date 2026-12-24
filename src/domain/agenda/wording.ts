// How the agenda words what it shows (port of the texts of Dom_Agenda). The
// sentences are keys of the texts of the interface: the engine brings a
// generic wording in French and in English, a pack its own (the Tracker keeps
// the exact wording of the original).
import type { IsoDate } from '../util/dates';
import type { AgendaFlag, AgendaResult, AgendaRow, Band } from './agenda';

export type Say = (key: string, params?: Record<string, unknown>) => string;

export const FLAG_SEPARATOR = ' - ';
export const LABEL_SEPARATOR = ' / ';
export const INFO_SEPARATOR = '  --  ';
/** R-PLN-77: a sub-item is drawn four spaces in, per level. */
export const SUB_INDENT = '    ';

/** R-PLN-71: "No task - Postponed". */
export const flagText = (flags: readonly AgendaFlag[], say: Say): string => flags.map((flag) => say(`agenda.flag.${flag}`)).filter((text) => text !== '').join(FLAG_SEPARATOR);
/** R-PLN-77: "P1 / PN / Type"; an empty part is left out. */
export const labelOf = (...parts: readonly string[]): string => parts.filter((part) => part.trim() !== '').join(LABEL_SEPARATOR);
/** R-PLN-72, R-PLN-77: the label of a row: indented under its item, "[BLOCKED] " first when it is blocked. */
export function displayLabel(row: Pick<AgendaRow, 'label' | 'indent' | 'blocked'>, say: Say): string {
  const text = `${SUB_INDENT.repeat(row.indent)}${row.label}`;
  return row.blocked ? say('agenda.blocked', { label: text }) : text;
}
/** R-PLN-68, C-PLN-60: "-- Overdue --", "-- Week of 2026-09-21 --". */
export const bandLabel = (band: Band, say: Say): string => (band === 'overdue' ? say('agenda.band.overdue') : say('agenda.band.week', { date: band }));

/** F-PLN-58: the line above the agenda: when it was built, what is late, the window, what is shown. */
export function infoLine(result: AgendaResult, generatedAt: string, say: Say): string {
  const parts = [
    say('agenda.info.generated', { at: generatedAt }),
    result.overdue === 0 ? say('agenda.info.nothingLate') : say('agenda.info.late', { count: result.overdue, blocked: result.blocked }),
    say('agenda.info.window', { days: result.horizonDays }),
    say('agenda.info.shown', { count: result.groups }),
  ];
  if (result.undated > 0) parts.push(say('agenda.info.undated', { count: result.undated }));
  if (!result.hasSubItems) parts.push(say('agenda.info.noSubItems'));
  return parts.join(INFO_SEPARATOR);
}

/** R-PLN-74: the question a follow-up date raises. */
export const warningText = (warning: { kind: 'past' | 'late'; date: IsoDate }, say: Say): string => say(`agenda.warn.${warning.kind}`, { date: warning.date });
