// The mark of a soft deletion (R-DAT-35): a record is deleted when it carries the instant of its deletion.
import type { Rec } from '../model/records';

export function isDeleted(rec: Rec | undefined): boolean {
  return !!rec && typeof rec._deletedOn === 'string' && rec._deletedOn.length > 0;
}

/** "deleted on 2026-11-23 by J. Smith": the date when it reads, the author when there is one (R-SCH-83, Dom_Deleted.DeletedPhrase). */
export function deletedPhrase(rec: Rec | undefined): string {
  const on = typeof rec?._deletedOn === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec._deletedOn) ? rec._deletedOn.slice(0, 10) : '';
  const by = typeof rec?._deletedBy === 'string' ? rec._deletedBy.trim() : '';
  return `deleted${on ? ` on ${on}` : ''}${by ? ` by ${by}` : ''}`;
}
