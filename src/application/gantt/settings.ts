// The choices of the user for the Gantt chart, as use cases (F-PLN-25, F-PLN-26,
// C-PLN-29..33): read from the settings the pack names, written in ONE gesture
// of the history; and the options of the chart itself (colours, symbols,
// thresholds, columns), edited in the application like any configuration.
import { SCALES, type Scale } from '../../domain/gantt/axis';
import { COLUMN_IDS, GANTT_FEATURE, type ColumnId, type GanttColors, type GanttOptions } from '../../domain/gantt/options';
import type { LevelFlags } from '../../domain/gantt/rows';
import { levelsText, readSettings, scaleWord, type GanttSettings } from '../../domain/gantt/settings';
import { hexToRgb } from '../../domain/gantt/spans';
import { ok, refused, type Result } from '../../domain/model/records';
import { PLANNING_FEATURE } from '../../domain/planning/options';
import { textOf } from '../../domain/util/text';
import { lineLabel } from '../../domain/work/model';
import { planningOptions } from '../planning/context';
import { contextOf } from '../work/context';
import { ganttOptions, ganttRefusal, type GanttServices } from './context';

export const SETTINGS_COMMAND = 'gantt.settings';
export const OPTIONS_COMMAND = 'gantt.options';

/** R-PLN-52: the settings of the user, read with their fallbacks. */
export function loadGanttSettings(services: GanttServices): GanttSettings {
  const options = ganttOptions(services);
  const keys = options.settings;
  const read = (key: string | undefined): unknown => (key ? services.settings.get<unknown>(key) : undefined);
  return readSettings({ scope: read(keys.scope), scale: read(keys.scale), showClosed: read(keys.showClosed), levels: read(keys.levels), critical: read(keys.critical) }, options);
}

/** What the scope setting holds for a project: what names it on its line (its number). */
export function scopeWordOf(services: GanttServices, projectId: string): string {
  const ctx = contextOf(services);
  const root = ctx?.levels[0];
  return ctx && root ? lineLabel(ctx, { level: root, id: projectId }) : projectId;
}

/** The project a scope setting names, if it still exists (F-PLN-24: "the project chosen no longer exists"). */
export function projectOfScope(services: GanttServices, scopeText: string): string | undefined {
  const ctx = contextOf(services);
  const root = ctx?.levels[0];
  if (!ctx || !root || scopeText.trim() === '') return undefined;
  const wanted = scopeText.trim().toUpperCase();
  return ctx.reader.table(root.entity).all().find((rec) => !ctx.reader.isHidden(root.entity, rec.id) && (rec.id.toUpperCase() === wanted || lineLabel(ctx, { level: root, id: rec.id }).trim().toUpperCase() === wanted))?.id;
}

export interface SettingsPatch {
  /** Every project; else the project named by `projectId`. */
  all?: boolean;
  projectId?: string;
  scale?: Scale;
  showClosed?: boolean;
  levels?: LevelFlags;
  critical?: boolean;
}

/**
 * F-PLN-25, F-PLN-26: keeps the choices in the settings the pack names (C-PLN-29..33), one gesture for all of them.
 * Refused when no level of rows is ticked. A choice the pack names no setting for is kept by the view alone.
 */
export function saveGanttSettings(services: GanttServices, patch: SettingsPatch, label = 'Gantt settings'): Result<void> {
  const options = ganttOptions(services);
  const keys = options.settings;
  if (patch.levels && !(patch.levels.root || patch.levels.line || patch.levels.item)) return refused(ganttRefusal('GANTT_LEVELS'));
  const writes: [string, unknown][] = [];
  if (keys.scope && patch.all === true) writes.push([keys.scope, options.allWord]);
  if (keys.scope && patch.all !== true && patch.projectId !== undefined) {
    const word = scopeWordOf(services, patch.projectId);
    if (contextOf(services)?.reader.table(contextOf(services)!.levels[0]!.entity).get(patch.projectId) === undefined) return refused(ganttRefusal('GANTT_SCOPE_PROJECT', { project: word }));
    writes.push([keys.scope, word]);
  }
  if (keys.scale && patch.scale !== undefined) writes.push([keys.scale, scaleWord(patch.scale, options)]);
  if (keys.showClosed && patch.showClosed !== undefined) writes.push([keys.showClosed, patch.showClosed]);
  if (keys.levels && patch.levels) {
    const text = levelsText(patch.levels, options);
    const multi = services.settings.def(keys.levels)?.kind === 'multilist';
    writes.push([keys.levels, multi ? text.split(options.levelSeparator) : text]);
  }
  if (keys.critical && patch.critical !== undefined) writes.push([keys.critical, patch.critical ? options.criticalWords.shown : options.criticalWords.hidden]);
  const changed = writes.filter(([key, value]) => JSON.stringify(services.settings.get<unknown>(key)) !== JSON.stringify(value));
  if (changed.length === 0) return ok(undefined);
  let failed: Result<void> | undefined;
  services.store.group({ label, command: SETTINGS_COMMAND }, () => {
    for (const [key, value] of changed) {
      const saved = services.settings.set(key, value);
      if (!saved.ok && !failed) failed = saved;
    }
  });
  return failed ?? ok(undefined);
}

export interface OptionsPatch {
  colors?: Partial<Omit<GanttColors, 'states' | 'markers'>> & { states?: Partial<GanttColors['states']>; markers?: Partial<GanttColors['markers']> };
  symbols?: Partial<GanttOptions['symbols']>;
  /** Days before its date a milestone reads "soon". */
  soonDays?: number;
  /** C-PLN-35: days before its end an open item reads "near" (an option of the planning, written in the same gesture). */
  nearDays?: number;
  columns?: ColumnId[];
  defaultScale?: Scale;
  itemOrder?: 'type' | 'date';
  stagePalette?: string[];
}

const colorsIn = (value: unknown, path: string, out: { name: string; value: string }[]): void => {
  if (typeof value === 'string') { if (!hexToRgb(value)) out.push({ name: path, value }); return; }
  if (typeof value === 'object' && value !== null) for (const [key, inner] of Object.entries(value)) colorsIn(inner, `${path}.${key}`, out);
};

/** C-PLN-36..40: changes the options of the chart; refused whole when a value cannot be used. One gesture; every screen reads the new ones at once. */
export function updateGanttOptions(services: GanttServices, patch: OptionsPatch, label = 'Gantt options'): Result<GanttOptions> {
  const wrong: { name: string; value: string }[] = [];
  colorsIn(patch.colors ?? {}, 'colors', wrong);
  for (const entry of patch.stagePalette ?? []) if (!hexToRgb(entry)) wrong.push({ name: 'stagePalette', value: entry });
  for (const [name, value] of Object.entries(patch.symbols ?? {})) if (textOf(value).trim() === '' || textOf(value).length > 3) wrong.push({ name: `symbols.${name}`, value: textOf(value) });
  if (patch.soonDays !== undefined && !(Number.isInteger(patch.soonDays) && patch.soonDays >= 0)) wrong.push({ name: 'soonDays', value: String(patch.soonDays) });
  if (patch.nearDays !== undefined && !(Number.isInteger(patch.nearDays) && patch.nearDays >= 0)) wrong.push({ name: 'nearDays', value: String(patch.nearDays) });
  if (patch.columns && (patch.columns.length === 0 || patch.columns.some((id) => !COLUMN_IDS.includes(id)))) wrong.push({ name: 'columns', value: patch.columns.join(', ') });
  if (patch.defaultScale !== undefined && !SCALES.includes(patch.defaultScale)) wrong.push({ name: 'defaultScale', value: String(patch.defaultScale) });
  if (wrong.length > 0) return refused(ganttRefusal('GANTT_OPTION', wrong[0]!));
  const current = ganttOptions(services);
  // An override replaces a whole option (one level deep): each one is written complete.
  const change: Record<string, unknown> = {};
  if (patch.colors) {
    change.colors = {
      ...current.colors, ...patch.colors,
      states: { ...current.colors.states, ...patch.colors.states }, markers: { ...current.colors.markers, ...patch.colors.markers },
    };
  }
  if (patch.symbols) change.symbols = { ...current.symbols, ...patch.symbols };
  if (patch.soonDays !== undefined) change.markers = { ...current.markers, soonDays: patch.soonDays };
  if (patch.columns) change.columns = [...new Set(patch.columns)];
  if (patch.defaultScale) change.defaultScale = patch.defaultScale;
  if (patch.itemOrder) change.itemOrder = patch.itemOrder;
  if (patch.stagePalette) change.stagePalette = patch.stagePalette;
  const planning = planningOptions(services).gantt;
  const saved = services.config.updateOverrides((draft) => {
    const features = (draft.features ?? {}) as Record<string, Record<string, unknown>>;
    draft.features = { ...features, [GANTT_FEATURE]: { ...features[GANTT_FEATURE], ...change } };
    if (patch.nearDays !== undefined && patch.nearDays !== planning.nearDays) {
      draft.features = { ...draft.features, [PLANNING_FEATURE]: { ...features[PLANNING_FEATURE], gantt: { ...planning, nearDays: patch.nearDays } } };
    }
  }, { label, command: OPTIONS_COMMAND });
  return saved.ok ? ok(ganttOptions(services)) : saved;
}
