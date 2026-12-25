// The demonstration data a pack declares (Tracker Set_Demo, F-APP-04): records
// with dates given in days from today, written in one gesture and removed in
// one gesture. Pure: the pack gives the records, this builds them for a day.
import { addDays, type IsoDate } from '../util/dates';

/** A date of the demonstration: so many days from the day it is loaded. */
export interface DayOffset {
  $days: number;
}

export interface DemoRecordDef {
  entity: string;
  /** Values; a `{ $days: n }` becomes a date, a `{ $ref: id }` the id of another record of the demonstration. */
  values: Record<string, unknown>;
}

export interface DemoDef {
  /** What the report says was loaded. */
  summary?: string;
  /** What the user must know of a demonstration (fictitious names). */
  warning?: string;
  /** Text fields marked by the rank of a second load, by entity (business keys must stay unique). */
  suffixed?: Record<string, string[]>;
  records: DemoRecordDef[];
  /**
   * What the features do once the records are loaded, in the same gesture, by the name they plugged it
   * under (F-APP-04: the draft of the baseline taken from the forecast). An unknown name does nothing.
   */
  steps?: string[];
}

export interface BuiltRecord {
  entity: string;
  values: Record<string, unknown>;
}

const isOffset = (value: unknown): value is DayOffset => typeof value === 'object' && value !== null && typeof (value as DayOffset).$days === 'number';
/** The record of `entity` whose `field` holds `value` (a delivered role, by its code). */
export interface FindRef {
  $find: { entity: string; field: string; value: unknown };
}
const isFind = (value: unknown): value is FindRef => typeof value === 'object' && value !== null && typeof (value as { $find?: unknown }).$find === 'object';
const isRef = (value: unknown): value is { $ref: string } => typeof value === 'object' && value !== null && typeof (value as { $ref?: unknown }).$ref === 'string';

/** The id a record of the demonstration takes for one load: the declared one, set apart by the suffix of the load. */
export const demoId = (id: string, suffix: string): string => (suffix.length === 0 ? id : `${id}-${suffix.trim()}`);

/**
 * The records for `today`. A second load (`suffix` " 2") takes other ids and
 * marks the texts named in `suffixed` so that nothing is overwritten.
 */
export function buildDemo(
  demo: DemoDef, today: IsoDate, suffix = '', suffixed: Readonly<Record<string, readonly string[]>> = demo.suffixed ?? {},
  find: (entity: string, field: string, value: unknown) => string | undefined = () => undefined,
): BuiltRecord[] {
  const value = (raw: unknown): unknown => {
    if (isOffset(raw)) return addDays(today, raw.$days);
    if (isRef(raw)) return demoId(raw.$ref, suffix);
    if (isFind(raw)) return find(raw.$find.entity, raw.$find.field, raw.$find.value) ?? null;
    if (Array.isArray(raw)) return raw.map(value);
    return raw;
  };
  return demo.records.map((record) => {
    const values: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(record.values)) values[key] = key === 'id' && typeof raw === 'string' ? demoId(raw, suffix) : value(raw);
    for (const field of suffixed[record.entity] ?? []) if (typeof values[field] === 'string' && suffix.length > 0) values[field] = `${values[field] as string}${suffix}`;
    return { entity: record.entity, values };
  });
}

/** The ids the demonstration wrote, by entity, whatever the load: what "remove the demonstration" deletes. */
export function demoIds(demo: DemoDef, existing: (entity: string, id: string) => boolean, maxLoads = 50): { entity: string; id: string }[] {
  const found: { entity: string; id: string }[] = [];
  for (let load = 1; load <= maxLoads; load += 1) {
    const suffix = load === 1 ? '' : ` ${load}`;
    let any = false;
    for (const record of demo.records) {
      const raw = record.values.id;
      if (typeof raw !== 'string') continue;
      const id = demoId(raw, suffix);
      if (existing(record.entity, id)) {
        found.push({ entity: record.entity, id });
        any = true;
      }
    }
    if (!any && load > 1) break;
  }
  return found;
}
