// A project kept as a model, and a project made from one. Pure: a model holds
// the records of a project without their identity, their dates as offsets
// from the start of the project, their links as keys local to the model.
import type { Rec } from '../model/records';
import { addDays, isIsoDate, toDayNumber, type IsoDate } from '../util/dates';
import type { ProjectTemplateOptions, TemplatePart } from './options';

export interface TemplateRecord {
  /** The key of the record inside the model (the links of the other records name it). */
  key: string;
  values: Record<string, unknown>;
  /** Days from the start of the project, by date field. */
  offsets: Record<string, number>;
  /** Keys of the records of the model each link names. */
  refs: Record<string, string | string[]>;
}
export interface TemplateContent {
  version: 1;
  project: Record<string, unknown>;
  /** Days from the start to the end of the project, when it had both. */
  duration: number | null;
  parts: { entity: string; records: TemplateRecord[] }[];
}

const isDate = (value: unknown): value is IsoDate => isIsoDate(value);
const days = (from: IsoDate, to: IsoDate): number => toDayNumber(to) - toDayNumber(from);

/** The date the offsets are counted from: the start of the project, else the earliest date of its records. */
export function anchorOf(options: ProjectTemplateOptions, project: Rec, records: ReadonlyMap<string, readonly Rec[]>): IsoDate | null {
  const start = options.project.start ? project[options.project.start] : null;
  if (isDate(start)) return start;
  let earliest: IsoDate | null = null;
  for (const part of options.parts) {
    for (const rec of records.get(part.entity) ?? []) {
      for (const field of part.dates) {
        const value = rec[field];
        if (isDate(value) && (earliest === null || value < earliest)) earliest = value;
      }
    }
  }
  return earliest;
}

/** Records of a part with the parents of the same entity first, so that a child is always created after its parent. */
function parentsFirst(part: TemplatePart, records: readonly Rec[]): Rec[] {
  const byId = new Map(records.map((rec) => [rec.id, rec]));
  const selfRef = part.refs.find((field) => records.some((rec) => typeof rec[field] === 'string' && byId.has(rec[field] as string)));
  if (!selfRef) return records.slice();
  const depth = (rec: Rec, seen = new Set<string>()): number => {
    const parent = byId.get(rec[selfRef] as string);
    if (!parent || seen.has(rec.id)) return 0;
    seen.add(rec.id);
    return 1 + depth(parent, seen);
  };
  return records.map((rec, index) => ({ rec, index, depth: depth(rec) })).sort((a, b) => a.depth - b.depth || a.index - b.index).map((entry) => entry.rec);
}

/**
 * Keeps a project as a model: `records` holds the living records of each part; `fieldsOf` the fields
 * of an entity a model may carry (stored, not computed). Identity, the link to the project and the
 * fields to start afresh are left out; a link to a record outside the model is dropped.
 */
export function captureProject(options: ProjectTemplateOptions, project: Rec, records: ReadonlyMap<string, readonly Rec[]>, fieldsOf: (entity: string) => readonly string[]): TemplateContent {
  const anchor = anchorOf(options, project, records);
  const known = new Set<string>();
  for (const part of options.parts) for (const rec of records.get(part.entity) ?? []) known.add(rec.id);
  const end = options.project.end ? project[options.project.end] : null;
  const content: TemplateContent = {
    version: 1,
    project: Object.fromEntries(options.project.copy.filter((field) => project[field] !== undefined && project[field] !== null).map((field) => [field, project[field]])),
    duration: anchor && isDate(end) && end >= anchor ? days(anchor, end) : null,
    parts: [],
  };
  for (const part of options.parts) {
    const skipped = new Set([...part.dates, ...part.refs, ...part.reset, ...(part.project ? [part.project] : []), ...(part.parent ? [part.parent.field] : []), 'id']);
    const out: TemplateRecord[] = parentsFirst(part, records.get(part.entity) ?? []).map((rec) => {
      const record: TemplateRecord = { key: rec.id, values: {}, offsets: {}, refs: {} };
      for (const field of fieldsOf(part.entity)) if (!skipped.has(field) && rec[field] !== undefined && rec[field] !== null && rec[field] !== '') record.values[field] = rec[field];
      for (const field of part.dates) if (anchor && isDate(rec[field])) record.offsets[field] = days(anchor, rec[field] as IsoDate);
      for (const field of [...part.refs, ...(part.parent ? [part.parent.field] : [])]) {
        const value = rec[field];
        if (Array.isArray(value)) {
          const kept = value.filter((id): id is string => typeof id === 'string' && known.has(id));
          if (kept.length > 0) record.refs[field] = kept;
        } else if (typeof value === 'string' && known.has(value)) record.refs[field] = value;
      }
      return record;
    });
    content.parts.push({ entity: part.entity, records: out });
  }
  return content;
}

/** What a model holds, by entity: said before a project is created from it. */
export const contentCounts = (content: TemplateContent | undefined): Record<string, number> =>
  Object.fromEntries((content?.parts ?? []).map((part) => [part.entity, part.records.length]));

/** Whether a stored value reads as the content of a model. */
export function isTemplateContent(value: unknown): value is TemplateContent {
  const content = value as TemplateContent | undefined;
  return content?.version === 1 && Array.isArray(content.parts) && typeof content.project === 'object';
}

/** The values of a record of the model in a project that starts on `start`: its fields, and its dates moved to the new start. */
export function recordValues(record: TemplateRecord, start: IsoDate | null): Record<string, unknown> {
  const values: Record<string, unknown> = { ...record.values };
  if (start) for (const [field, offset] of Object.entries(record.offsets)) values[field] = addDays(start, offset);
  return values;
}

/** The dates of a project made from a model: its start, and its end as far from it as in the model. */
export function projectDates(options: ProjectTemplateOptions, content: TemplateContent, start: IsoDate | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (start && options.project.start) out[options.project.start] = start;
  if (start && options.project.end && content.duration !== null) out[options.project.end] = addDays(start, content.duration);
  return out;
}
