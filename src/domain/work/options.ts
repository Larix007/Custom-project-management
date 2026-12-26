// What a configuration pack says of its work items (`pack.features.work`,
// architecture § 4): which entity is the work item, which fields play which
// part, what closes what. The engine names no entity, no field and no status:
// everything below comes from the pack and can be changed in the application
// (the options are merged with the overrides of the workspace).
import type { LevelDef } from '../model/schema';
import type { EventOptions, MilestoneOptions, PeopleOptions, SourcingOptions, StageOptions, TemplateOptions } from './options-parts';

export type { EventOptions, MilestoneOptions, PeopleOptions, SourcingOptions, StageOptions, TemplateOptions } from './options-parts';

/** The fields of a work item, by the part they play. Only `status` and `end` are needed. */
export interface ItemFields {
  status: string;
  /** The item is dated by its END (architecture § 4). */
  end: string;
  /** Derived from the end and the lead time while the item is open; kept once it is closed. */
  start?: string;
  /** Calendar days before the end; "empty = follows the type". */
  leadTime?: string;
  type?: string;
  title?: string;
  completedOn?: string;
  followUp?: string;
  /** The item's own predecessors: when present they replace those of its type. */
  predecessors?: string;
  comments?: string;
  cancelReason?: string;
  cancelledBy?: string;
  cancelledOn?: string;
  /** The parent item, when items nest in the same entity (recursive sub-tasks). */
  parent?: string;
  /** A stored copy of the next deadline, emptied at each save (the value is computed). */
  nextDeadline?: string;
}

export interface LevelChangeOptions {
  /** Head of the notes written in the comments ("Change of level" by default). */
  noteHead?: string;
  /** What ends the comments of a merge that are too long to be kept whole. */
  noteOverflow?: string;
  /** Amount fields of an item that a merge adds up and a split shares in equal parts. */
  amounts?: string[];
  /** Entities whose rows a deletion leaves hidden with the items, counted in the question; every entity that names an item when absent. */
  attached?: string[];
  /** Fields the items of a merge must share for their amounts to add up (currency, category...). */
  sameFields?: string[];
}

/** The catalogue of work-item types. */
export interface TypeOptions {
  entity: string;
  fields: {
    name: string;
    level?: string;
    stage?: string;
    sort?: string;
    active?: string;
    defaultStatus?: string;
    defaultLeadTime?: string;
    /** Titles of the sub-items created with an item of the type. */
    checklist?: string;
    predecessors?: string;
    parallelWithPrevious?: string;
  };
  /** Separator of the titles of a checklist. */
  checklistSeparator: string;
}

/** The sub-items of a work item: a checklist (depth 1) or a recursive breakdown. */
export interface SubItemOptions {
  entity: string;
  fields: { parent: string; title: string; status: string; end?: string; completedOn?: string; followUp?: string };
  /** 1 = a flat checklist under the item; null = no limit (items nest in themselves). */
  maxDepth: number | null;
}

export interface CascadeOptions {
  /** Closing an item closes its open sub-items with the same closing status (R-SCH-102). */
  closeSubItems: boolean;
  /** An end date written on a closed item reopens it (R-SCH-90). */
  endDateReopens: boolean;
  /** Reopening or adding an open sub-item reopens its closed parent. */
  subItemReopensParent: boolean;
  /** The last open sub-item closed as done closes the parent as done. */
  parentFollowsSubItems: boolean;
}

export interface WorkOptions {
  item: { entity: string; fields: ItemFields };
  types?: TypeOptions;
  subItems?: SubItemOptions;
  statusList: string;
  /** At most one living or deleted item per type and per line (C-SCH-29). */
  onePerTypePerLine: boolean;
  cascades: CascadeOptions;
  /** Ceiling of a lead time in the calculations, in days (C-SCH-09). */
  maxLeadTime: number;
  /** R-SCH-87: a new item takes the default lead time of its type, COPIED; false (the default): it stays empty and follows its type, live. */
  newItemCopiesLead: boolean;
  /** An item whose end is at most this many days away is "soon". */
  soonDays: number;
  /** Key of the setting that replaces today's date when it holds one (tests, demonstrations). */
  todaySetting?: string;
  /** Longest text of a comments field (C-SCH-45). */
  maxComments: number;
  /** The field that names a line of each level in a label ("P-100 / 0332417130"); the title of the record by default. */
  lineLabels?: Record<string, string>;
  /** The change of level of a type (R-SCH-53): the head of the notes it writes, the amounts it adds up or shares. */
  levelChange?: LevelChangeOptions;
  people?: PeopleOptions;
  sourcing?: SourcingOptions;
  templates?: TemplateOptions;
  milestones?: MilestoneOptions;
  stages?: StageOptions;
  events?: EventOptions;
}

export const WORK_FEATURE = 'work';
export const MAX_LEAD_TIME_DAYS = 36500;

const CASCADES: CascadeOptions = { closeSubItems: true, endDateReopens: true, subItemReopensParent: false, parentFollowsSubItems: false };

/** The options as the engine reads them: what the pack leaves out takes its default. */
export function readWorkOptions(raw: unknown): WorkOptions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const given = raw as Partial<WorkOptions>;
  if (!given.item?.entity || !given.item.fields?.status || !given.item.fields.end || !given.statusList) return undefined;
  const maxDepth = given.subItems?.maxDepth;
  return {
    item: given.item,
    types: given.types ? { ...given.types, checklistSeparator: given.types.checklistSeparator ?? '|' } : undefined,
    subItems: given.subItems ? { ...given.subItems, maxDepth: typeof maxDepth === 'number' && maxDepth > 0 ? Math.floor(maxDepth) : null } : undefined,
    statusList: given.statusList,
    onePerTypePerLine: given.onePerTypePerLine === true,
    cascades: { ...CASCADES, ...(given.cascades ?? {}) },
    maxLeadTime: typeof given.maxLeadTime === 'number' && given.maxLeadTime >= 0 ? given.maxLeadTime : MAX_LEAD_TIME_DAYS,
    newItemCopiesLead: given.newItemCopiesLead === true,
    soonDays: typeof given.soonDays === 'number' && given.soonDays >= 0 ? given.soonDays : 7,
    todaySetting: given.todaySetting || undefined,
    maxComments: typeof given.maxComments === 'number' && given.maxComments > 0 ? given.maxComments : 30000,
    lineLabels: given.lineLabels,
    levelChange: given.levelChange,
    people: given.people,
    sourcing: given.sourcing ? {
      ...given.sourcing, wholeDays: given.sourcing.wholeDays ?? [], amounts: given.sourcing.amounts ?? [], texts: given.sourcing.texts ?? [],
      baseCurrency: given.sourcing.baseCurrency ?? '',
    } : undefined,
    templates: given.templates,
    milestones: given.milestones,
    stages: given.stages,
    events: given.events ? { ...given.events, maxDescription: given.events.maxDescription ?? 30000 } : undefined,
  };
}

/** True when sub-items live in the entity of the items themselves (recursive breakdown). */
export function isRecursive(options: WorkOptions): boolean {
  return options.subItems !== undefined && options.subItems.entity === options.item.entity;
}

/** The levels of the pack from the root down (a level follows its parent). */
export function orderedLevels(levels: readonly LevelDef[]): LevelDef[] {
  const out: LevelDef[] = [];
  const add = (parent: string | undefined): void => {
    for (const level of levels) {
      if ((level.parent ?? undefined) !== parent || out.includes(level)) continue;
      out.push(level);
      add(level.key);
    }
  };
  add(undefined);
  for (const level of levels) if (!out.includes(level)) out.push(level);
  return out;
}
