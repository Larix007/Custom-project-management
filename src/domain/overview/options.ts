// What a configuration pack says of the overview of a project
// (`pack.features.overview`): which dates matter, which records are the
// steps its progress is read by, which records are its gates. Every name
// comes from the pack; a pack that says nothing gets an overview derived
// from its work options and from the dates of its project entity.
import type { EntityDef } from '../model/schema';
import type { WorkOptions } from '../work/options';

export const OVERVIEW_FEATURE = 'overview';

export interface KeyDateSpec {
  /** A date field of the project. */
  field: string;
  label?: string;
}

/** The steps the progress of a project is read by: the phase of a task, the stage of the type of an activity. */
export interface StepSpec {
  via: 'field' | 'type';
  field: string;
  entity: string;
}

export interface GateSpec {
  entity: string;
  /** The field of a gate that names its project. */
  project: string;
  date: string;
  status: string;
  /** The list whose roles say a gate is decided; the list of the status field by default. */
  statusList?: string;
  /** The field of a gate that names the step it closes. */
  step?: string;
}

export interface OverviewOptions {
  keyDates: KeyDateSpec[];
  steps?: StepSpec;
  gate?: GateSpec;
  /** How many days ahead a date reads "soon". */
  soonDays: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

function readSteps(raw: unknown, entities: readonly EntityDef[]): StepSpec | undefined {
  if (!isRecord(raw)) return undefined;
  const field = text(raw.field);
  const entity = text(raw.entity);
  return field && entity && entities.some((def) => def.key === entity) ? { via: raw.via === 'type' ? 'type' : 'field', field, entity } : undefined;
}

function readGate(raw: unknown, entities: readonly EntityDef[]): GateSpec | undefined {
  if (!isRecord(raw)) return undefined;
  const def = entities.find((candidate) => candidate.key === raw.entity);
  const has = (key: unknown): key is string => typeof key === 'string' && def !== undefined && def.fields.some((field) => field.key === key);
  if (!def || !has(raw.project) || !has(raw.date) || !has(raw.status)) return undefined;
  return { entity: def.key, project: raw.project, date: raw.date, status: raw.status, statusList: text(raw.statusList), step: has(raw.step) ? raw.step : undefined };
}

/**
 * The options of the overview: those of the pack over what its work options imply. `outlineGroup` is
 * the tier of groups the breakdown of the pack names (`features.outline.group`), read as plain data:
 * the steps of the overview are the same records unless the pack says otherwise.
 */
export function readOverviewOptions(
  raw: unknown, work: WorkOptions | undefined, entities: readonly EntityDef[], rootEntity: string, outlineGroup?: unknown,
): OverviewOptions {
  const given = isRecord(raw) ? raw : {};
  const root = entities.find((def) => def.key === rootEntity);
  const named = Array.isArray(given.keyDates)
    ? given.keyDates.filter(isRecord).map((item) => ({ field: text(item.field) ?? '', label: text(item.label) }))
      .filter((item) => root?.fields.some((field) => field.key === item.field && field.kind === 'date'))
    : undefined;
  const stages = work?.stages && work.types?.fields.stage ? { via: 'type' as const, field: work.types.fields.stage, entity: work.stages.entity } : undefined;
  return {
    // Every date of the project when the pack names none.
    keyDates: named ?? (root?.fields ?? []).filter((field) => field.kind === 'date' && field.options?.hidden !== true).map((field) => ({ field: field.key })),
    steps: readSteps(given.steps, entities) ?? readSteps(outlineGroup, entities) ?? stages,
    gate: readGate(given.gate, entities),
    soonDays: typeof given.soonDays === 'number' && given.soonDays >= 0 ? Math.floor(given.soonDays) : work?.soonDays ?? 7,
  };
}
