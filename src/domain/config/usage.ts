// What removing or changing a field touches: how many records hold a value
// in it. Shown before the gesture, so that it is decided knowingly. Pure.
import { isEmptyValue } from '../data/values';
import type { Reader } from '../model/reading';

export interface FieldUsage {
  /** Living records that hold a value in the field. */
  records: number;
  /** Records in the bin that hold one: they keep it whatever is done. */
  deleted: number;
  /** Living records of the entity, holding a value or not. */
  total: number;
}

export function fieldUsage(reader: Reader, entity: string, key: string): FieldUsage {
  const usage: FieldUsage = { records: 0, deleted: 0, total: 0 };
  for (const rec of reader.table(entity).all({ includeDeleted: true })) {
    const deleted = typeof rec._deletedBatch === 'string' && rec._deletedBatch.length > 0;
    if (!deleted) usage.total += 1;
    if (isEmptyValue(rec[key])) continue;
    if (deleted) usage.deleted += 1;
    else usage.records += 1;
  }
  return usage;
}

/** The kinds a field added by the workspace can be: what a user types or picks, nothing the engine owns. */
export const CUSTOM_FIELD_KINDS = ['text', 'longtext', 'integer', 'number', 'money', 'percent', 'date', 'bool', 'list', 'multilist', 'ref'] as const;
