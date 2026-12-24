// The mark of a soft deletion (R-DAT-35): a record is deleted when it carries the instant of its deletion.
import type { Rec } from '../model/records';

export function isDeleted(rec: Rec | undefined): boolean {
  return !!rec && typeof rec._deletedOn === 'string' && rec._deletedOn.length > 0;
}
