// Which record a row of a file names: the key of each target read by the
// rules of its fields, then compared to the records of the workspace and to
// what the other rows create (R-IMP-04, R-IMP-15). Rows of a breakdown that
// carry the same key at different places are different records (R-IMP-24).
import { clean, normalizeCode } from '../util/text';
import { cellText } from './cells';
import type { ImportFieldSpec, ImportKeyPart, ImportProfileSpec, ImportTargetSpec } from './profile';
import type { ImportWorld, RowReader, WorldRecord } from './reading';
import type { SourceRow } from './source';

export interface KeySegment { field: string; value?: unknown; ref?: string }

export type Resolved =
  | { kind: 'none' }
  | { kind: 'existing'; unit: string; rec: WorldRecord; display: string; written: string }
  | { kind: 'deleted'; unit: string; rec: WorldRecord; display: string; written: string }
  /** `many`: the text names that many records by something other than their key. */
  | { kind: 'new'; unit: string; display: string; written: string; segments: KeySegment[]; many?: number };

/** The records of a target: its own, or those of the target it says it shares. */
export const spaceOf = (target: ImportTargetSpec): string => target.sameAs ?? target.key;

interface RowKey { key: string; shown: string[]; written: string; segments: KeySegment[] }

export interface MatcherContext {
  profile: ImportProfileSpec;
  rows: readonly SourceRow[];
  world: ImportWorld;
  reader: RowReader;
  /** Units a refused record blocks: what hangs from them is not named. */
  blocked: ReadonlySet<string>;
  /** A record of a catalogue the key needs and the workspace does not have. */
  lookupMissing(target: ImportTargetSpec, part: NonNullable<ImportKeyPart['lookup']>): void;
}

export interface Matcher {
  /** The record of a target a row names: one that exists, one to create, or none when its key is incomplete. */
  resolve(row: SourceRow, target: ImportTargetSpec): Resolved;
  /** The records of a target a text names from a row: lines of the file and records of the workspace of the same place. */
  named(row: SourceRow, target: ImportTargetSpec, text: string): Exclude<Resolved, { kind: 'none' }>[];
}

/** The field of a target that says under which record of the same target it stands. */
export const placeField = (target: ImportTargetSpec): ImportFieldSpec | undefined => target.fields.find((field) => field.names === 'one');

export function createMatcher({ profile, rows, world, reader, blocked, lookupMissing }: MatcherContext): Matcher {
  const indexes = new Map<string, Map<string, WorldRecord[]>>();
  const resolved = new Map<string, Resolved>();
  const keys = new Map<string, RowKey | null>();
  const placed = new Map<string, Map<SourceRow, { rec?: WorldRecord; nth: number }>>();
  const targetOf = (key: string): ImportTargetSpec | undefined => profile.targets.find((target) => target.key === key);
  const readAsCode = (column: string): boolean => profile.columns.find((candidate) => candidate.key === column)?.read === 'code';

  const lookupId = (part: NonNullable<ImportKeyPart['lookup']>): string | undefined =>
    world.records(part.entity).find((rec) => !rec.deleted && normalizeCode(rec.values[part.field]) === normalizeCode(part.code) && (part.active === undefined || rec.values[part.active] !== false))?.id;

  const recordKey = (target: ImportTargetSpec, rec: WorldRecord): string => target.match.map((part) => (part.target !== undefined || part.lookup !== undefined
    ? `#${clean(rec.values[part.field])}` : normalizeCode(world.text(target.entity, part.field, rec.values[part.field])))).join('|');

  /** The records of each key, the living ones first. */
  function recordsOf(target: ImportTargetSpec): Map<string, WorldRecord[]> {
    let index = indexes.get(spaceOf(target));
    if (index) return index;
    index = new Map();
    for (const deleted of [false, true]) {
      for (const rec of world.records(target.entity)) if (rec.deleted === deleted) index.set(recordKey(target, rec), [...(index.get(recordKey(target, rec)) ?? []), rec]);
    }
    indexes.set(spaceOf(target), index);
    return index;
  }

  /** The key of a row for a target; `named` stands for the text of its column when another record is looked for. */
  function readKey(row: SourceRow, target: ImportTargetSpec, named?: string): RowKey | null {
    const parts: string[] = [];
    const shown: string[] = [];
    const segments: KeySegment[] = [];
    let written = '';
    for (const part of target.match) {
      if (part.column !== undefined) {
        const text = named ?? reader.read(row, part.column).text;
        if (text === '' && part.optional) { parts.push(''); segments.push({ field: part.field, value: null }); continue; }
        if (text === '') return null;
        // The key is read by the rule of its field: a list by its label, a reference by its code.
        const read = world.read(target.entity, part.field, text);
        parts.push(normalizeCode(read.ok ? world.text(target.entity, part.field, read.value) : text));
        shown.push(readAsCode(part.column) ? normalizeCode(text) : text);
        if (written === '') written = text;
        segments.push({ field: part.field, value: read.ok ? read.value : text });
      } else if (part.target !== undefined) {
        const other = targetOf(part.target);
        const owner: Resolved = other ? resolve(row, other) : { kind: 'none' };
        if (owner.kind === 'none' || owner.kind === 'deleted' || blocked.has(owner.unit)) return null;
        parts.push(owner.kind === 'existing' ? `#${owner.rec.id}` : `@${owner.unit}`);
        if (!part.silent) shown.push(owner.display);
        segments.push(owner.kind === 'existing' ? { field: part.field, value: owner.rec.id } : { field: part.field, ref: owner.unit });
      } else if (part.lookup !== undefined) {
        const id = lookupId(part.lookup);
        if (id === undefined) { lookupMissing(target, part.lookup); return null; }
        parts.push(`#${id}`);
        segments.push({ field: part.field, value: id });
      } else {
        const value = part.period === 'year' ? world.year : part.value;
        parts.push(normalizeCode(value));
        segments.push({ field: part.field, value });
      }
    }
    return { key: parts.join('|'), shown, written, segments };
  }

  function keyOf(row: SourceRow, target: ImportTargetSpec): RowKey | null {
    const memoKey = `${row.row}|${target.key}`;
    let key = keys.get(memoKey);
    if (key === undefined) { key = readKey(row, target); keys.set(memoKey, key); }
    return key;
  }

  /** The title of the line a row stands under: '' at the top, undefined when the file does not say. */
  function placeOf(row: SourceRow, target: ImportTargetSpec, place: ImportFieldSpec | undefined): string | undefined {
    if (!place) return undefined;
    const cell = reader.read(row, place.column);
    if (cell.present) return normalizeCode(cell.text);
    if (row.above === undefined) return undefined;
    const over = rows.find((other) => other.row === row.above);
    return normalizeCode(over ? cellText(over.cells[target.match.find((part) => part.column !== undefined)?.column ?? '']) : '');
  }

  /** R-IMP-24: rows of one key at different places (or that repeat it, when the target says so) each take their own record: the one that stands at the same place, else the next. */
  function placesOf(target: ImportTargetSpec, place: ImportFieldSpec | undefined): Map<SourceRow, { rec?: WorldRecord; nth: number }> {
    let answer = placed.get(target.key);
    if (answer) return answer;
    answer = new Map();
    placed.set(target.key, answer);
    const groups = new Map<string, Map<string, SourceRow[]>>();
    for (const row of rows) {
      const key = keyOf(row, target);
      if (!key) continue;
      const group = groups.get(key.key) ?? new Map<string, SourceRow[]>();
      const identity = target.repeats ? String(row.row) : row.code ?? placeOf(row, target, place) ?? '';
      group.set(identity, [...(group.get(identity) ?? []), row]);
      groups.set(key.key, group);
    }
    for (const [key, group] of groups) {
      const held = recordsOf(target).get(key) ?? [];
      const free = held.filter((rec) => !rec.deleted);
      const taken = new Map<string, WorldRecord>();
      const take = (identity: string, at: number): void => { if (at >= 0) taken.set(identity, free.splice(at, 1)[0]!); };
      for (const [identity, [row]] of group) {
        const wanted = placeOf(row!, target, place);
        if (place && wanted !== undefined) take(identity, free.findIndex((rec) => normalizeCode(world.text(target.entity, place.field, rec.values[place.field])) === wanted));
      }
      for (const identity of group.keys()) if (!taken.has(identity) && free.length > 0) take(identity, 0);
      const gone = held.every((rec) => rec.deleted) ? held[0] : undefined;
      let nth = 0;
      for (const [identity, list] of group) {
        nth += 1;
        for (const row of list) answer.set(row, { rec: taken.get(identity) ?? gone, nth });
      }
    }
    return answer;
  }

  /** The records named by something else than their key: a project by its name, when the file does not carry its code. */
  function aliased(target: ImportTargetSpec, text: string): WorldRecord[] {
    const also = target.match.length === 1 ? target.match[0]!.also ?? [] : [];
    if (also.length === 0) return [];
    return world.records(target.entity).filter((rec) => !rec.deleted && also.some((field) => normalizeCode(rec.values[field]) === normalizeCode(text)));
  }

  function answerFor(target: ImportTargetSpec, found: RowKey, rec: WorldRecord | undefined, suffix = ''): Exclude<Resolved, { kind: 'none' }> {
    const { written, segments } = found;
    const unit = `${spaceOf(target)}|${found.key}${suffix}`;
    const display = found.shown.join('|');
    if (rec) return { kind: rec.deleted ? 'deleted' : 'existing', unit, rec, display, written };
    const others = aliased(target, written);
    if (others.length === 1) {
      const key = recordKey(target, others[0]!);
      return { kind: 'existing', unit: `${spaceOf(target)}|${key}`, rec: others[0]!, display: key, written };
    }
    return { kind: 'new', unit, display, written, segments, ...(others.length > 1 ? { many: others.length } : {}) };
  }

  function resolve(row: SourceRow, target: ImportTargetSpec): Resolved {
    const memoKey = `${row.row}|${target.key}`;
    const known = resolved.get(memoKey);
    if (known) return known;
    const found = keyOf(row, target);
    const place = placeField(target);
    let answer: Resolved = { kind: 'none' };
    if (found && (place || target.repeats)) {
      const spot = placesOf(target, place).get(row);
      answer = answerFor(target, found, spot?.rec, (spot?.nth ?? 1) > 1 ? `|${spot!.nth}` : '');
    } else if (found) {
      answer = answerFor(target, found, found.key.includes('@') ? undefined : recordsOf(target).get(found.key)?.[0]);
    }
    resolved.set(memoKey, answer);
    return answer;
  }

  function named(row: SourceRow, target: ImportTargetSpec, text: string): Exclude<Resolved, { kind: 'none' }>[] {
    const wanted = readKey(row, target, text);
    if (!wanted) return [];
    const out = new Map<string, Exclude<Resolved, { kind: 'none' }>>();
    const add = (found: Exclude<Resolved, { kind: 'none' }>): void => void out.set(found.kind === 'new' ? found.unit : found.rec.id, found);
    for (const other of rows) {
      if (keyOf(other, target)?.key !== wanted.key) continue;
      const found = resolve(other, target);
      if (found.kind === 'new' || found.kind === 'existing') add(found);
    }
    for (const rec of recordsOf(target).get(wanted.key) ?? []) if (!rec.deleted) add(answerFor(target, wanted, rec));
    return [...out.values()];
  }

  return { resolve, named };
}
