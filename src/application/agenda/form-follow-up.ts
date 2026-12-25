// The follow-up date typed in the window of an item or of a sub-item
// (F-SCH-12, F-SCH-13, R-PLN-74): the same questions as the follow-up dialog
// of the agenda - already past, after the due date - asked before the save,
// from what the form holds. A date cleared or left as it was asks nothing.
import { postponementWarnings } from '../../domain/agenda/agenda';
import type { Rec } from '../../domain/model/records';
import { parseDateEntry, type IsoDate } from '../../domain/util/dates';
import { contextOf, todayOf } from '../work/context';
import { agendaOptions, type AgendaServices } from './agenda';

const dateOfEntry = (value: unknown): IsoDate | null => (typeof value === 'string' && value.trim() !== '' ? parseDateEntry(value.trim()) ?? null : null);

export function formFollowUpWarnings(
  services: AgendaServices, entity: string, entries: { record?: Rec; draft: Readonly<Record<string, unknown>> },
): { kind: 'past' | 'late'; date: IsoDate }[] {
  const ctx = contextOf(services);
  if (!ctx || !agendaOptions(services)) return [];
  const { item, subItems } = ctx.options;
  const fields = entity === item.entity ? item.fields : subItems && entity === subItems.entity ? subItems.fields : undefined;
  if (!fields?.followUp) return [];
  const previous = dateOfEntry(entries.record?.[fields.followUp]);
  return postponementWarnings(dateOfEntry(entries.draft[fields.followUp]), fields.end ? dateOfEntry(entries.draft[fields.end]) : null, todayOf(services, ctx), previous);
}
