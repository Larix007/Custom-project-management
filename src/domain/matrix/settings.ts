// The settings a pack binds to its matrix (`features.matrix.defaultsFrom`):
// the state a view starts from before the user arranged it - fixed columns,
// hidden stages, modes switched on, sub-item columns, the named view last
// applied - and the colour a user gave a family of columns. The Tracker kept
// all of it in shared workbook settings (C-DAT-03..11, C-DAT-20..26); here
// they are the user's own first values, and what the user arranges afterwards
// lives in the saved view. Pure: the settings are read through `read`.
import { clean } from '../util/text';
import { servedMode } from './modes';
import type { MatrixFamily, MatrixOptions, MatrixSheet } from './options';

/** The setting keys of one sheet. */
export interface SheetSettingKeys {
  /** Codes of the fixed columns shown, joined by `layoutSeparator`; empty = the delivered layout (C-DAT-03, C-DAT-20). */
  layout?: string;
  /** Ids of the hidden stages, joined by `stageSeparator` (C-DAT-21, C-DAT-22). */
  hiddenStages?: string;
  /** Id of the named view last applied; empty or unknown = the standard view (C-DAT-25, C-DAT-26). */
  view?: string;
  /** What the named views of this sheet hold in their sheet field ("PART"). */
  viewSheet?: string;
}

/** Where the named views a setting points at are kept (C-DAT-98). */
export interface NamedViewSource {
  entity: string;
  fields: { sheet: string; layout: string; mode: string; hiddenStages: string };
}

export interface MatrixSettingKeys {
  /** Mode key -> the yes/no setting that switches it on (C-DAT-09, C-DAT-10, C-DAT-23, C-DAT-24). */
  modes?: Record<string, string>;
  /** The yes/no setting of the sub-item columns (C-DAT-11). */
  subItems?: string;
  /** Family key -> the colour setting of its headers (C-DAT-04..08). */
  familyColors?: Record<string, string>;
  /** The colour setting of a family that names none (C-DAT-08: computed columns and any unknown family). */
  otherFamilyColor?: string;
  sheets?: Record<string, SheetSettingKeys>;
  layoutSeparator?: string;
  stageSeparator?: string;
  views?: NamedViewSource;
}

/** Reads the STORED value of a setting: undefined when the setting follows its default. */
export type StoredSetting = (key: string) => unknown;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function readSettingKeys(raw: unknown): MatrixSettingKeys | undefined {
  return isObject(raw) ? (raw as MatrixSettingKeys) : undefined;
}

const isOn = (value: unknown): boolean => value === true || (typeof value === 'string' && /^(true|yes|1)$/i.test(value.trim()));

/** A list kept as text ("PN|PART", "S04;S05") or as an array: its entries, blanks left out. */
export function splitSetting(value: unknown, separator: string): string[] {
  if (Array.isArray(value)) return value.map((entry) => clean(entry)).filter((entry) => entry !== '');
  return clean(value) === '' ? [] : String(value).split(separator).map((entry) => clean(entry)).filter((entry) => entry !== '');
}

type Row = Record<string, unknown>;

/**
 * The state a view of the sheet starts from, as `readMatrixState` reads it:
 * undefined when the settings say nothing. The named view last applied gives
 * its columns, its mode and its hidden stages (C-DAT-25, C-DAT-26); the
 * settings of the sheet come over it. Among the modes switched on the highest
 * priority is served, and a mode never served with the sub-item columns gives
 * way when they are shown (C-DAT-09..11, C-DAT-23, C-DAT-24, R-SMX-26).
 */
export function stateFromSettings(
  options: MatrixOptions, sheet: MatrixSheet, read: StoredSetting, viewById: (entity: string, id: string) => Row | undefined = () => undefined,
): Record<string, unknown> | undefined {
  const keys = options.defaultsFrom;
  if (!keys) return undefined;
  const mine = keys.sheets?.[sheet.id] ?? {};
  const out: Record<string, unknown> = {};

  const viewId = mine.view ? clean(read(mine.view)) : '';
  const view = viewId !== '' && keys.views ? viewById(keys.views.entity, viewId) : undefined;
  if (view && keys.views && (!mine.viewSheet || clean(view[keys.views.fields.sheet]).toUpperCase() === mine.viewSheet.toUpperCase())) {
    const layout = splitSetting(view[keys.views.fields.layout], keys.layoutSeparator ?? '|');
    if (layout.length > 0) out.layout = layout;
    const hidden = splitSetting(view[keys.views.fields.hiddenStages], keys.stageSeparator ?? ';');
    if (hidden.length > 0) out.hiddenStages = hidden;
    const mode = clean(view[keys.views.fields.mode]);
    if (mode !== '') out.mode = mode;
  }

  if (mine.layout) {
    const layout = splitSetting(read(mine.layout), keys.layoutSeparator ?? '|');
    if (layout.length > 0) out.layout = layout;
  }
  if (mine.hiddenStages) {
    const hidden = splitSetting(read(mine.hiddenStages), keys.stageSeparator ?? ';');
    if (hidden.length > 0) out.hiddenStages = hidden;
  }
  const on = Object.entries(keys.modes ?? {}).filter(([, key]) => isOn(read(key))).map(([mode]) => mode);
  const subItems = keys.subItems ? isOn(read(keys.subItems)) : false;
  if (on.length > 0 || subItems) {
    const served = servedMode(options.modes, { on, subItems });
    out.mode = served.key;
    if (subItems) out.subItems = true;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());

/**
 * C-DAT-04..08: the families with the colour the user chose for each. A colour
 * setting that follows its default is not read: the family keeps the colour of
 * the workspace. A family that names no setting takes the one of the "other" families.
 */
export function familiesWithSettings(options: MatrixOptions, read: StoredSetting): MatrixFamily[] {
  const keys = options.defaultsFrom;
  if (!keys?.familyColors && !keys?.otherFamilyColor) return options.families;
  return options.families.map((family) => {
    const key = keys.familyColors?.[family.key] ?? keys.otherFamilyColor;
    const chosen = key ? read(key) : undefined;
    return isColor(chosen) ? { ...family, color: chosen.trim() } : family;
  });
}
