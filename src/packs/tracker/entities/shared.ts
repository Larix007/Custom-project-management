// What every Tracker entity says about its original table (schema/tables.yaml).
import type { EntityDef } from '../../../domain/model/schema';
import type { Extra } from '../fields';

/** How the Tracker forms the key of the table (R-DAT-03, R-DAT-05). */
export type TrackerIdFormat = 'uuid' | 'code' | 'sequence' | 'derived' | 'none';

/** `exportTable` and the options that describe the original table of an entity. */
export function table(
  name: string, sheet: string, idFormat: TrackerIdFormat, keyColumn?: string, more?: Record<string, unknown>,
): Pick<EntityDef, 'exportTable' | 'options'> {
  return { exportTable: name, options: { sheet, idFormat, ...(keyColumn ? { keyColumn } : {}), ...more } };
}

/** The archive perimeter of a project: its rows leave with it (R-DAT-45). */
export const PROJECT_ARCHIVE = 'project';

/** A column specific to the customer of the Tracker (architecture § 4: custom field). */
export const CUSTOM: Extra = { custom: true };

/** A column inherited from v1: always empty, ignored, kept for the export contract (C-DAT-112). */
export const LEGACY: Extra = { readOnly: true, group: 'legacy', options: { legacy: true, hidden: true } };
