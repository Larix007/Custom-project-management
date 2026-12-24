// What "Reset" empties (Tracker Set_Maintenance.Purge, Set_Rules): the work
// data always, the reference lists when they are restored to the delivered
// values, the settings that name work data; system tables never (R-APP-51,
// R-APP-52, C-APP-51 to C-APP-54). The classes come from the schema, the
// exceptions and the settings from the pack.
import type { EntityDef, SettingDef } from '../model/schema';
import { tableClasses } from './integrity';

/** What the pack says of the reset, beside the class of its entities. */
export interface ResetOptions {
  /** Entities emptied with the work data although their class is `reference` (parts, suppliers, employees of the Tracker). */
  alsoEmptied?: string[];
  /** Entities never emptied although their class is `work`. */
  kept?: string[];
  /** Settings forgotten only when the reference lists are restored (C-APP-54: the views and stages restored with them). */
  forgetOnRestore?: string[];
  /** Keys forgotten by every reset, beside the settings marked `forgetOnReset`. */
  forgetKeys?: string[];
  /** Key prefixes forgotten by every reset, beside the settings marked `forgetOnReset` ("Tracker_Gantt"). */
  forgetPrefixes?: string[];
}

export interface ResetPlan {
  /** Entities whose rows are all removed. */
  emptied: string[];
  /** Entities emptied then seeded again (restore only). */
  restored: string[];
  /** Setting keys whose stored value is removed. */
  forgotten: string[];
}

/** True for a setting a reset forgets (Set_Rules.IsResetSettingKey): marked by the pack, or under one of its prefixes, case aside. */
export function isResetSetting(key: string, defs: readonly SettingDef[], options: ResetOptions = {}): boolean {
  const lowered = key.trim().toLowerCase();
  if (defs.some((def) => def.forgetOnReset === true && def.key.toLowerCase() === lowered)) return true;
  if ((options.forgetKeys ?? []).some((candidate) => candidate.toLowerCase() === lowered)) return true;
  return (options.forgetPrefixes ?? []).some((prefix) => lowered.startsWith(prefix.toLowerCase()));
}

/** True for a setting forgotten when the reference lists are restored (Set_Rules.IsRestoreSettingKey). */
export function isRestoreSetting(key: string, options: ResetOptions = {}): boolean {
  const lowered = key.trim().toLowerCase();
  return (options.forgetOnRestore ?? []).some((candidate) => candidate.toLowerCase() === lowered);
}

export function resetPlan(
  schema: readonly EntityDef[], settings: readonly SettingDef[], storedSettingKeys: readonly string[], restore: boolean, options: ResetOptions = {},
): ResetPlan {
  const classes = tableClasses(schema);
  const also = new Set(options.alsoEmptied ?? []);
  const kept = new Set(options.kept ?? []);
  const emptied = [...classes.work.filter((key) => !kept.has(key)), ...classes.reference.filter((key) => also.has(key))];
  const restored = restore ? classes.reference.filter((key) => !also.has(key)) : [];
  const forgotten = storedSettingKeys.filter((key) => isResetSetting(key, settings, options) || (restore && isRestoreSetting(key, options)));
  return { emptied, restored, forgotten: Array.from(new Set(forgotten)) };
}
