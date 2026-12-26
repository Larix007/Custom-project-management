// "Pick many into a working copy" (F-CFG-21: the Add Activities window of a Phase Template): an entity may
// say, in `options.pickMany`, that its records are added to their parent several at once, each from a record
// picked in a catalogue. The window lists the candidates still open, the picks are added one after the
// other to a WORKING COPY of the records of the parent - each is checked against the copy as the earlier
// picks left it - and the whole is written as one gesture. Pure: no store, no screen.
import type { Rec } from '../model/records';
import type { Reader } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';
import { clean } from '../util/text';
import { displayOrder } from './listing';
import { isActiveRecord, recordTitle } from './policy';

/** The texts of the window a pack may say in its own words; {parent}, {label}, {held}, {values}, {count} are filled in. */
export interface PickManyTexts {
  title?: string;
  action?: string;
  note?: string;
  /** The caption of the column that shows what the records already there are reserved to. */
  reserveColumn?: string;
  reserveTitle?: string;
  reserveHeld?: string;
  reservePrompt?: string;
  reserveNote?: string;
  reserveRequired?: string;
  addedOne?: string;
  addedMany?: string;
}

export interface PickManySpec {
  /** The reference field of a new record that receives the record picked. */
  field: string;
  /** The field that names the parent the picks are added to (the scope of the list the window is asked from). */
  within: string;
  /** The fields of the picked entity the window shows, in order. */
  columns: string[];
  /** A chain of references of the picked entity that ranks the candidates (the stage of a type) before their own order. */
  rankBy?: string[];
  /**
   * A multi-value field that reserves a record of the parent to some values (empty: to all of them). A candidate
   * already there "for all" is closed; one there for some values is offered again, and its own values are asked.
   * Without it a candidate already there is closed.
   */
  reserve?: string;
  texts?: PickManyTexts;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/** The pick-many window of an entity, when its definition describes a usable one (fields that exist, a reference to pick from). */
export function pickManyOf(def: EntityDef | undefined): PickManySpec | undefined {
  const raw = def?.options?.pickMany;
  if (!def || !isObject(raw) || typeof raw.field !== 'string' || typeof raw.within !== 'string') return undefined;
  const has = (key: string): FieldDef | undefined => def.fields.find((field) => field.key === key);
  if (!has(raw.field)?.ref || !has(raw.within)?.ref) return undefined;
  const reserve = typeof raw.reserve === 'string' && has(raw.reserve) ? raw.reserve : undefined;
  return {
    field: raw.field, within: raw.within, columns: strings(raw.columns), rankBy: strings(raw.rankBy),
    ...(reserve ? { reserve } : {}), texts: isObject(raw.texts) ? (raw.texts as PickManyTexts) : {},
  };
}

/** A record of the working copy: what is stored for the parent, then what the picks add. */
export type CopyRow = Readonly<Record<string, unknown>>;

const sameId = (a: unknown, b: unknown): boolean => clean(a).toUpperCase() === clean(b).toUpperCase();
const valuesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : clean(value) === '' ? [] : clean(value).split(/[;,]/)).map((item) => clean(item)).filter((item) => item !== '');

/** The working copy as the window opens: the living records of the parent. */
export function startCopy(reader: Reader, def: EntityDef, spec: PickManySpec, parentId: string): CopyRow[] {
  return reader.table(def.key).all().filter((rec) => !reader.isHidden(def.key, rec.id) && rec[spec.within] === parentId);
}

/** What the records of the copy made from this pick are reserved to, in order (Dom_Phases.HeldSubstTypes); none when the spec reserves nothing. */
export function heldValues(copy: readonly CopyRow[], spec: PickManySpec, pick: string): string[] {
  if (!spec.reserve) return [];
  return copy.filter((row) => sameId(row[spec.field], pick)).flatMap((row) => valuesOf(row[spec.reserve!]));
}

/** A pick is closed once the copy holds it "for all": with an empty reservation, or at all when nothing is reserved (Dom_Phases.TypeOpenToAdd). */
export function isClosedPick(copy: readonly CopyRow[], spec: PickManySpec, pick: string): boolean {
  return copy.some((row) => sameId(row[spec.field], pick) && (!spec.reserve || valuesOf(row[spec.reserve]).length === 0));
}

export interface PickCandidate {
  id: string;
  rec: Rec;
  /** "Name (CODE)": how a question names the candidate. */
  label: string;
  /** What the copy already reserves it to, joined; empty when it is not there yet. */
  held: string;
}

export const HELD_JOIN = '; ';

/**
 * The candidates of the window: the active records of the picked entity still open in the copy, by the rank
 * the spec names then in their own order (Ref_PhaseItems.PickRows).
 */
export function pickCandidates(reader: Reader, def: EntityDef, spec: PickManySpec, copy: readonly CopyRow[]): PickCandidate[] {
  const source = reader.entityDef(def.fields.find((field) => field.key === spec.field)?.ref ?? '');
  if (!source) return [];
  const open = reader.table(source.key).all()
    .filter((rec) => !reader.isHidden(source.key, rec.id) && isActiveRecord(source, rec) && !isClosedPick(copy, spec, rec.id));
  const ranked = displayOrder(reader, { ...source, options: { ...source.options, rankBy: spec.rankBy ?? [] } }, open);
  return ranked.map((rec) => {
    const title = recordTitle(source, rec, reader);
    return { id: rec.id, rec, label: title === rec.id ? rec.id : `${title} (${rec.id})`, held: heldValues(copy, spec, rec.id).join(HELD_JOIN) };
  });
}

/** The values a pick is created with: its parent, the record picked and, when asked, what it is reserved to ("A; B" typed is two values). */
export function pickValues(spec: PickManySpec, parentId: string, pick: string, reserved?: unknown): Record<string, unknown> {
  const own = spec.reserve ? valuesOf(reserved) : [];
  return { [spec.within]: parentId, [spec.field]: pick, ...(spec.reserve && own.length > 0 ? { [spec.reserve]: own } : {}) };
}

/** A pick that the copy already holds for some values needs its own: they are asked before it is added. */
export const needsReservation = (copy: readonly CopyRow[], spec: PickManySpec, pick: string): boolean => heldValues(copy, spec, pick).length > 0;

/** A text of the window: the words of the pack when it gives them, else those of the engine; {name} filled in. */
export function pickText(spec: PickManySpec, key: keyof PickManyTexts, fallback: string, params: Record<string, unknown> = {}): string {
  const text = spec.texts?.[key] ?? fallback;
  return text.replace(/\{(\w+)\}/g, (hole, name: string) => (name in params ? String(params[name]) : hole));
}
