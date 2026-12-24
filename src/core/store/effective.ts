// "Empty = follows the default" (architecture § 4, principle 3): the stored
// value and the effective value of a field are two things.
import type { Rec } from '../model/records';
import type { Reader, SettingsService } from '../model/services';
import { isEmptyValue } from './values';

const MAX_DEPTH = 8;

/**
 * The effective value of a field: the stored one when it holds something
 * (0 and false are values), else what the field inherits, step by step
 * (FieldDef.inherit: a referenced record, a setting, a constant), else what an
 * empty value stands for (FieldDef.emptyMeans), else the stored emptiness.
 */
export function effective(
  reader: Reader,
  settings: Pick<SettingsService, 'get'> | undefined,
  entity: string,
  rec: Rec,
  fieldKey: string,
  depth = 0,
): unknown {
  const stored = rec[fieldKey];
  if (!isEmptyValue(stored)) return stored;
  const def = reader.entityDef(entity);
  const field = def?.fields.find((f) => f.key === fieldKey);
  if (!def || !field) return stored ?? null;
  if (depth < MAX_DEPTH) {
    for (const step of field.inherit ?? []) {
      let value: unknown;
      if ('via' in step) {
        const link = def.fields.find((f) => f.key === step.via);
        const targetId = rec[step.via];
        if (!link?.ref || typeof targetId !== 'string' || targetId.length === 0) continue;
        if (!reader.entityDef(link.ref)) continue;
        const target = reader.table(link.ref).get(targetId);
        if (!target) continue;
        value = effective(reader, settings, link.ref, target, step.field, depth + 1);
      } else if ('setting' in step) {
        value = settings?.get(step.setting);
      } else {
        value = step.value;
      }
      if (!isEmptyValue(value)) return value;
    }
  }
  return field.emptyMeans !== undefined ? field.emptyMeans : stored ?? null;
}

/** True when the field holds nothing of its own and follows a default. */
export function followsDefault(rec: Rec, fieldKey: string): boolean {
  return isEmptyValue(rec[fieldKey]);
}
