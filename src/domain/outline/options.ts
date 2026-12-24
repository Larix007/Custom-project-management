// What a configuration pack says of the breakdown of a project
// (`pack.features.outline`): which tiers stand between the project and its
// work items (the lines of the lower levels, the groups the items fall in),
// which fields carry the order, the effort and the progress, how the WBS
// codes are written and what a parent shows of its breakdown. The engine
// names no entity and no field: a pack that says nothing gets a breakdown
// derived from its work options, and everything here is changed in the
// application (the options are merged with the overrides of the workspace).
import type { EntityDef } from '../model/schema';
import { isRecursive, type WorkOptions } from '../work/options';

export const OUTLINE_FEATURE = 'outline';

/** How the rank of a node among its siblings is written at one depth. */
export type NumberStyle = 'decimal' | 'upperAlpha' | 'lowerAlpha' | 'upperRoman' | 'lowerRoman';
export const NUMBER_STYLES: readonly NumberStyle[] = ['decimal', 'upperAlpha', 'lowerAlpha', 'upperRoman', 'lowerRoman'];

/** The scheme of the WBS codes: "1.2.3" by default, "A.1.a", "ATLAS-01-02"… */
export interface WbsScheme {
  /** The style of each depth, the first one for the top; the last one repeats below. */
  styles: NumberStyle[];
  separator: string;
  /** Written before every code; `{project}` stands for the key of the project. */
  prefix: string;
  /** Least number of digits of a decimal rank (2 writes "01"). */
  pad: number;
  /** The rank of the first sibling: 1, or 0. */
  start: number;
}

export const DEFAULT_SCHEME: WbsScheme = { styles: ['decimal'], separator: '.', prefix: '', pad: 1, start: 1 };
export const MAX_SEPARATOR = 3;
export const MAX_PREFIX = 20;
export const MAX_PAD = 6;

/** A tier of groups between a line and its items: the phase of a task, the stage of the type of an activity. */
export interface GroupTier {
  /** `field`: the group is the record a field of the item references; `type`: the record a field of its type references. */
  via: 'field' | 'type';
  field: string;
  /** The entity of the groups. */
  entity: string;
  /** The groups of the project are shown even without an item (its phases); only those in use otherwise. */
  showEmpty: boolean;
}

export interface OutlineFields {
  /** The manual order of the items among their siblings. */
  sort?: string;
  /** A percentage 0..100 typed on an item; without it the progress reads the statuses. */
  progress?: string;
  /** The estimated effort of an item, summed up to its parents. */
  effort?: string;
  /** Who is in charge of an item. */
  assignee?: string;
}

export interface RollUpOptions {
  /** A parent shows the span of its breakdown: earliest start, latest end. */
  dates: boolean;
  /** A parent shows the sum of the efforts below it. */
  effort: boolean;
  /** How the progress of a parent weighs its leaves: by their effort, each for one, or not at all. */
  progress: 'effort' | 'count' | 'none';
  /** `computed`: an item that has sub-items shows the roll-up in place of its own values; `own`: it keeps its own. */
  parents: 'computed' | 'own';
}

export interface OutlineOptions {
  /** The lines of the lower levels are nodes under the project (PN Levels). */
  lines: boolean;
  group?: GroupTier;
  /**
   * The groups and the lines take a number in the codes ("1" the phase, "1.1" its first task). `false`: only the
   * items are numbered, 1, 2, 3 in the order of the tree, whether the groups are shown or not.
   */
  numberTiers: boolean;
  fields: OutlineFields;
  wbs: WbsScheme;
  rollUp: RollUpOptions;
}

const text = (value: unknown, max: number, fallback: string): string => (typeof value === 'string' && value.length <= max ? value : fallback);
const whole = (value: unknown, min: number, max: number, fallback: number): number =>
  (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback);

/** A scheme as the engine reads it: what is missing or unusable takes its default. */
export function readScheme(raw: unknown): WbsScheme {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Partial<WbsScheme>;
  const styles = Array.isArray(given.styles) ? given.styles.filter((style): style is NumberStyle => NUMBER_STYLES.includes(style)) : [];
  return {
    styles: styles.length > 0 ? styles : [...DEFAULT_SCHEME.styles],
    separator: text(given.separator, MAX_SEPARATOR, DEFAULT_SCHEME.separator),
    prefix: text(given.prefix, MAX_PREFIX, DEFAULT_SCHEME.prefix),
    pad: whole(given.pad, 1, MAX_PAD, DEFAULT_SCHEME.pad),
    start: whole(given.start, 0, 1, DEFAULT_SCHEME.start),
  };
}

const fieldOf = (def: EntityDef | undefined, key: unknown): string | undefined =>
  (typeof key === 'string' && def?.fields.some((field) => field.key === key) ? key : undefined);

/** The first field of the entity that matches, by key. */
const firstField = (def: EntityDef | undefined, pattern: RegExp, kinds: readonly string[]): string | undefined =>
  def?.fields.find((field) => pattern.test(field.key) && kinds.includes(field.kind))?.key;

/**
 * The tier of groups a pack gets when it names none: the stage of the type of an item when the
 * pack has stages, else the first reference of an item to an entity that belongs to the project
 * and is ordered (its phases).
 */
function defaultGroup(work: WorkOptions, entities: readonly EntityDef[], rootEntity: string): GroupTier | undefined {
  if (work.stages && work.types?.fields.stage) return { via: 'type', field: work.types.fields.stage, entity: work.stages.entity, showEmpty: false };
  const item = entities.find((def) => def.key === work.item.entity);
  for (const field of item?.fields ?? []) {
    if (field.kind !== 'ref' || !field.ref || field.ref === work.item.entity || field.ref === rootEntity) continue;
    const target = entities.find((def) => def.key === field.ref);
    const links = !target?.parent ? [] : Array.isArray(target.parent) ? target.parent : [target.parent];
    if (target && links.some((link) => link.entity === rootEntity)) return { via: 'field', field: field.key, entity: target.key, showEmpty: true };
  }
  return undefined;
}

/**
 * The options of the breakdown: those of the pack over the ones its work options imply.
 * `entities` and `rootEntity` (the entity of the projects) are read to find the fields a pack does not name.
 */
export function readOutlineOptions(raw: unknown, work: WorkOptions, entities: readonly EntityDef[], rootEntity: string, levelCount: number): OutlineOptions {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Partial<OutlineOptions>;
  const item = entities.find((def) => def.key === work.item.entity);
  const fields = (given.fields ?? {}) as OutlineFields;
  const namedSort = typeof item?.options?.sortField === 'string' ? item.options.sortField : 'sort';
  const group = given.group === null ? undefined : given.group?.entity && given.group.field
    ? { via: given.group.via === 'type' ? 'type' as const : 'field' as const, field: given.group.field, entity: given.group.entity, showEmpty: given.group.showEmpty !== false }
    : defaultGroup(work, entities, rootEntity);
  const rollUp = (given.rollUp ?? {}) as Partial<RollUpOptions>;
  const progress = fieldOf(item, fields.progress) ?? firstField(item, /^(progress|percentComplete|completion)$/i, ['percent', 'number', 'integer']);
  const effort = fieldOf(item, fields.effort) ?? firstField(item, /^(estimate|effort|work|load)$/i, ['number', 'integer']);
  return {
    lines: given.lines ?? levelCount > 1,
    group,
    numberTiers: given.numberTiers !== false,
    fields: {
      sort: fieldOf(item, fields.sort) ?? fieldOf(item, namedSort),
      progress, effort,
      assignee: fieldOf(item, fields.assignee) ?? firstField(item, /^(assignee|owner|responsible)$/i, ['ref', 'user']),
    },
    wbs: readScheme(given.wbs),
    rollUp: {
      dates: rollUp.dates ?? true,
      effort: rollUp.effort ?? effort !== undefined,
      progress: rollUp.progress === 'effort' || rollUp.progress === 'count' || rollUp.progress === 'none' ? rollUp.progress : effort ? 'effort' : 'count',
      // A recursive breakdown makes summary tasks; the item of a checklist keeps its own dates (its tasks only tell its next deadline).
      parents: rollUp.parents === 'own' || rollUp.parents === 'computed' ? rollUp.parents : isRecursive(work) ? 'computed' : 'own',
    },
  };
}
