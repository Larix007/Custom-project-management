// The plan of an import: every row of the file matched to the records it
// names, what would be created, filled, replaced or cleared, and every refusal
// with its row. Nothing is written here. Generalises the Tracker's
// Imp_WatsPlan: the first row that speaks of a record wins, a refused row
// gives nothing but may name what a valid row creates (R-IMP-04..R-IMP-16, R-IMP-22).
import { clean, fillTemplate, normalizeCode } from '../util/text';
import { classifyChange, decideFill, fallbackValue, recordLabel, sourceLocation } from './diff';
import type { ImportFieldSpec, ImportProfileSpec, ImportTargetSpec } from './profile';
import { matchingPersons, personName, RowReader, type ImportWorld, type SourceInfo, type WorldRecord } from './reading';
import { ImportResult, sayWith, type Say } from './report';
import type { SourceRow } from './source';

export interface PlannedCreation {
  unit: string;
  target: string;
  entity: string;
  label: string;
  values: Record<string, unknown>;
  /** Fields that receive the id of a record created by the same import, by the unit of that record. */
  refs: Record<string, string>;
  /** What is written once the record exists, in the same gesture: a date that closes a step closes it after its creation (R-IMP-19). */
  then?: Record<string, unknown>;
  /** The fields the file filled, as the report names them. */
  fills: string[];
  fillsAs?: string;
  row: number;
  location: string;
}

export interface PlannedChange {
  unit: string;
  target: string;
  entity: string;
  id: string;
  label: string;
  field: string;
  fieldLabel: string;
  kind: 'fill' | 'replace' | 'clear';
  before: string;
  after: string;
  value: unknown;
  /** Other fields the change writes with it (a completion date closes the step). */
  also?: Record<string, unknown>;
  row: number;
  location: string;
}

export type LineStatus = 'create' | 'update' | 'same' | 'refused';
export interface PlannedLine { row: number; status: LineStatus; notes: string[] }

export interface ImportPlan {
  profile: ImportProfileSpec;
  source: SourceInfo;
  result: ImportResult;
  creations: PlannedCreation[];
  changes: PlannedChange[];
  /** The existing records the valid rows name, by unit. */
  touched: Map<string, { target: string; label: string }>;
  lines: PlannedLine[];
}

type Resolved =
  | { kind: 'none' }
  | { kind: 'existing'; unit: string; rec: WorldRecord; display: string; written: string }
  | { kind: 'deleted'; unit: string; rec: WorldRecord; display: string; written: string }
  | { kind: 'new'; unit: string; display: string; written: string; segments: KeySegment[] };

interface KeySegment { field: string; value?: unknown; ref?: string }
interface Candidate extends PlannedCreation { texts: Record<string, string>; needs: Set<string>; named: boolean }
interface Reading { text: string; value: unknown; refused: boolean; present: boolean; unknownList?: boolean }

const differs = (a: string, b: string): boolean => a.trim().toLowerCase() !== b.trim().toLowerCase();

export function buildPlan(profile: ImportProfileSpec, rows: readonly SourceRow[], world: ImportWorld, source: SourceInfo, fallback?: Say): ImportPlan {
  const say = sayWith(profile.messages, fallback);
  const result = new ImportResult(say);
  const reader = new RowReader(profile.columns, source, result);
  const notes = new Map<number, string[]>();
  const note = (row: SourceRow, text: string): void => void notes.set(row.row, [...(notes.get(row.row) ?? []), text]);
  const locate = (row: SourceRow): string => sourceLocation(source.book, source.sheet, row.row);
  const error = (row: SourceRow, message: string): void => { result.addError(`${locate(row)}: ${message}`); note(row, message); };
  const warn = (row: SourceRow, group: string, head: string, lead = '', value = ''): void => {
    result.addGroupedWarning(group, reader.at(row), head, lead, value);
    note(row, head);
  };
  const targetOf = (key: string): ImportTargetSpec | undefined => profile.targets.find((target) => target.key === key);
  /** The records of a target: its own, or those of the target it says it shares. */
  const spaceOf = (target: ImportTargetSpec): string => target.sameAs ?? target.key;
  const year = { year: world.year };
  const columnLabel = (key: string | undefined): string => profile.columns.find((column) => column.key === key)?.label ?? key ?? '';
  const fieldLabel = (spec: ImportFieldSpec): string => fillTemplate(spec.label ?? columnLabel(spec.column), year);
  const indexes = new Map<string, Map<string, WorldRecord>>();
  const resolved = new Map<string, Resolved>();
  const candidates = new Map<string, Candidate>();
  const touched = new Map<string, { target: string; label: string }>();
  const blocked = new Set<string>();
  const seen = new Map<string, string>();
  const changes: PlannedChange[] = [];
  const readings = new Map<string, Reading>();
  const onceNotes = new Set<string>();

  const lookupId = (part: NonNullable<ImportTargetSpec['match'][number]['lookup']>): string | undefined =>
    world.records(part.entity).find((rec) => !rec.deleted && normalizeCode(rec.values[part.field]) === normalizeCode(part.code) && (part.active === undefined || rec.values[part.active] !== false))?.id;

  function indexOf(target: ImportTargetSpec): Map<string, WorldRecord> {
    let index = indexes.get(spaceOf(target));
    if (index) return index;
    index = new Map();
    for (const rec of world.records(target.entity)) {
      const key = target.match.map((part) => (part.target !== undefined || part.lookup !== undefined
        ? `#${clean(rec.values[part.field])}` : normalizeCode(world.text(target.entity, part.field, rec.values[part.field])))).join('|');
      const known = index.get(key);
      if (!known || (known.deleted && !rec.deleted)) index.set(key, rec);
    }
    indexes.set(spaceOf(target), index);
    return index;
  }

  /** The record of a target a row names: one that exists, one to create, or none when its key is incomplete. */
  function resolve(row: SourceRow, target: ImportTargetSpec): Resolved {
    const memoKey = `${row.row}|${target.key}`;
    const known = resolved.get(memoKey);
    if (known) return known;
    const keys: string[] = [];
    const shown: string[] = [];
    const segments: KeySegment[] = [];
    let written = '';
    let complete = true;
    for (const part of target.match) {
      if (part.column !== undefined) {
        const text = reader.read(row, part.column).text;
        if (text === '' && part.optional) { keys.push(''); segments.push({ field: part.field, value: null }); continue; }
        if (text === '') { complete = false; break; }
        // The key is read by the rule of its field: a list by its label, a reference by its code.
        const read = world.read(target.entity, part.field, text);
        keys.push(normalizeCode(read.ok ? world.text(target.entity, part.field, read.value) : text));
        shown.push(profile.columns.find((column) => column.key === part.column)?.read === 'code' ? normalizeCode(text) : text);
        if (written === '') written = text;
        segments.push({ field: part.field, value: read.ok ? read.value : text });
      } else if (part.target !== undefined) {
        const other = targetOf(part.target);
        const owner = other ? resolve(row, other) : { kind: 'none' as const };
        if (owner.kind === 'none' || owner.kind === 'deleted' || blocked.has(owner.unit)) { complete = false; break; }
        keys.push(owner.kind === 'existing' ? `#${owner.rec.id}` : `@${owner.unit}`);
        if (!part.silent) shown.push(owner.display);
        segments.push(owner.kind === 'existing' ? { field: part.field, value: owner.rec.id } : { field: part.field, ref: owner.unit });
      } else if (part.lookup !== undefined) {
        const id = lookupId(part.lookup);
        if (id === undefined) {
          if (!onceNotes.has(`${target.key}|${part.lookup.code}`)) {
            onceNotes.add(`${target.key}|${part.lookup.code}`);
            result.addWarning(say('LOOKUP_MISSING', { label: target.labelPlural ?? target.label, code: part.lookup.code, fields: target.fields.map(fieldLabel).join(', ') }));
          }
          complete = false;
          break;
        }
        keys.push(`#${id}`);
        segments.push({ field: part.field, value: id });
      } else {
        const value = part.period === 'year' ? world.year : part.value;
        keys.push(normalizeCode(value));
        segments.push({ field: part.field, value });
      }
    }
    let answer: Resolved = { kind: 'none' };
    if (complete) {
      const key = keys.join('|');
      const unit = `${spaceOf(target)}|${key}`;
      const display = shown.join('|');
      const rec = key.includes('@') ? undefined : indexOf(target).get(key);
      if (rec) answer = rec.deleted ? { kind: 'deleted', unit, rec, display, written } : { kind: 'existing', unit, rec, display, written };
      else answer = { kind: 'new', unit, display, written, segments };
    }
    resolved.set(memoKey, answer);
    return answer;
  }

  /** The value a row gives to a field of a record, read once. */
  function readField(row: SourceRow, target: ImportTargetSpec, spec: ImportFieldSpec, display: string): Reading {
    const memoKey = `${row.row}|${target.key}|${spec.field}`;
    const known = readings.get(memoKey);
    if (known) return known;
    const cell = reader.read(row, spec.column);
    let reading: Reading = { text: '', value: null, refused: cell.refused, present: cell.present };
    if (cell.text !== '') {
      const params = { column: columnLabel(spec.column), value: cell.text };
      if (spec.person) {
        const matches = matchingPersons(world, spec.person, cell.text);
        if (matches.length === 1) {
          reading = { ...reading, text: personName(matches[0]!.values[spec.person.first], matches[0]!.values[spec.person.last]), value: matches[0]!.id };
        } else {
          result.recordRefusal(params.column);
          warn(row, `TQ${Math.min(matches.length, 2)}|${cell.text.toUpperCase()}`, say(matches.length === 0 ? 'PERSON_NONE' : 'PERSON_MANY', { ...params, count: matches.length }), say('PERSON_LEAD'), display);
          reading = { ...reading, refused: true };
        }
      } else if (spec.list) {
        const matched = world.list(target.entity, spec.field)?.match(cell.text);
        reading = matched === undefined ? { ...reading, text: cell.text, unknownList: true } : { ...reading, text: matched, value: matched };
      } else {
        const read = world.read(target.entity, spec.field, cell.raw ?? cell.text);
        if (read.ok) reading = { ...reading, text: world.text(target.entity, spec.field, read.value), value: read.value };
        else {
          reader.refuseEntry(row, spec.column!, read.problem);
          note(row, read.problem);
          reading = { ...reading, refused: true };
        }
      }
    }
    readings.set(memoKey, reading);
    return reading;
  }

  function currentText(target: ImportTargetSpec, spec: ImportFieldSpec, rec: WorldRecord): string {
    if (!spec.person) return world.text(target.entity, spec.field, rec.values[spec.field]);
    const holder = world.records(spec.person.entity).find((person) => person.id === clean(rec.values[spec.field]));
    return holder ? personName(holder.values[spec.person.first], holder.values[spec.person.last]) : clean(rec.values[spec.field]);
  }

  function unknownList(row: SourceRow, target: ImportTargetSpec, spec: ImportFieldSpec, display: string, text: string, current: string | null, candidate?: Candidate): void {
    const label = recordLabel(target.label, display);
    const params = { column: columnLabel(spec.column), value: text, label, key: display, current: current ?? '' };
    result.recordRefusal(params.column);
    if (spec.list?.fallback === undefined) {
      warn(row, `D|${spec.field}|${text.toUpperCase()}`, say('LIST_UNKNOWN', params), say('LIST_UNKNOWN_LEAD'), display);
    } else if (current !== null) {
      warn(row, `PT|${label}|${text.toUpperCase()}`, say('LIST_KEEPS', params));
    } else if (candidate && candidate.texts[spec.field] === undefined) {
      const chosen = fallbackValue(world.list(target.entity, spec.field)?.active ?? [], spec.list.fallback);
      candidate.values[spec.field] = chosen;
      candidate.texts[spec.field] = chosen;
      warn(row, `PT|${label}|${text.toUpperCase()}`, say('LIST_FALLBACK', { ...params, resolved: chosen }));
    }
  }

  /** R-IMP-10: the first row that gives a value to a field of an existing record is the one that counts. */
  function noteChange(row: SourceRow, target: ImportTargetSpec, found: Extract<Resolved, { kind: 'existing' }>, spec: ImportFieldSpec): void {
    if (spec.column === undefined || spec.createOnly) return;
    const label = recordLabel(target.label, found.display);
    const reading = readField(row, target, spec, found.display);
    const current = currentText(target, spec, found.rec);
    if (reading.unknownList) return unknownList(row, target, spec, found.display, reading.text, current);
    const seenKey = `${found.unit}|${spec.field}`;
    const first = seen.get(seenKey);
    if (first !== undefined) {
      if (reading.text !== '' && differs(first, reading.text)) {
        warn(row, `C|${seenKey}`, say('KEPT_EARLIER', { label, field: fieldLabel(spec), value: first }), say('KEPT_EARLIER_LEAD'), reading.text);
      }
      return;
    }
    const kind = classifyChange(current, reading.text, { clearable: spec.clearable === true, columnPresent: reading.present, refused: reading.refused });
    if (kind === 'none') return;
    seen.set(seenKey, reading.text);
    if (kind === 'same') return result.recordFill(fieldLabel(spec), 'same');
    const sets = spec.sets;
    const closes = kind !== 'clear' && sets && !(sets.unless ?? []).some((held) => normalizeCode(held) === normalizeCode(found.rec.values[sets.field])) ? { [sets.field]: sets.value } : undefined;
    changes.push({
      unit: found.unit, target: spaceOf(target), entity: target.entity, id: found.rec.id, label, field: spec.field, fieldLabel: fieldLabel(spec),
      kind, before: current, after: reading.text, value: kind === 'clear' ? null : reading.value, also: closes, row: row.row, location: locate(row),
    });
  }

  /** R-IMP-10: a record to create takes each value from the first row that gives it. */
  function fillNew(row: SourceRow, target: ImportTargetSpec, candidate: Candidate, spec: ImportFieldSpec, display: string): void {
    if (spec.column === undefined) return;
    const reading = readField(row, target, spec, display);
    if (reading.unknownList) return unknownList(row, target, spec, display, reading.text, null, candidate);
    if (reading.text === '') return;
    const current = candidate.texts[spec.field] ?? '';
    const outcome = decideFill(current, reading.text);
    if (outcome === 'different' && candidate.needs.has(spec.field)) {
      warn(row, `C|${candidate.unit}`, say('NEW_NEED_DIFFERENT', { kind: target.label, key: display, value: current }), say('KEPT_EARLIER_LEAD'), reading.text);
    } else if (outcome === 'different') {
      warn(row, `F|${candidate.label}|${fieldLabel(spec)}`, say('NEW_HAS_EARLIER', { label: candidate.label, field: fieldLabel(spec), value: current }), say('NEW_HAS_EARLIER_LEAD'), reading.text);
    } else if (outcome === 'write') {
      if (spec.sets) candidate.then = { ...candidate.then, [spec.field]: reading.value, [spec.sets.field]: spec.sets.value };
      else candidate.values[spec.field] = reading.value;
      candidate.texts[spec.field] = reading.text;
      candidate.fills.push(fieldLabel(spec));
    }
  }

  const creatable = (row: SourceRow, target: ImportTargetSpec): boolean => {
    if (target.create === false) return false;
    const owner = target.createWith !== undefined ? targetOf(target.createWith) : undefined;
    return target.createWith === undefined || (owner !== undefined && resolve(row, owner).kind === 'new');
  };

  /** A record to create, when the row brings what its creation needs; the sentence of the refusal otherwise. */
  function candidateOf(row: SourceRow, target: ImportTargetSpec, found: Extract<Resolved, { kind: 'new' }>): Candidate | string | null {
    const known = candidates.get(found.unit);
    if (known) return known;
    for (const need of target.createNeeds ?? []) {
      const spec = target.fields.find((field) => field.column === need.column);
      const unread = spec !== undefined && readField(row, target, spec, found.display).value === null;
      if (reader.read(row, need.column).text === '' || unread) return need.message === undefined ? null : fillTemplate(need.message, { key: found.written, column: columnLabel(need.column) });
    }
    const candidate: Candidate = {
      unit: found.unit, target: spaceOf(target), entity: target.entity, label: recordLabel(target.label, found.display), values: { ...target.constants }, refs: {},
      fills: [], fillsAs: target.fillsAs === undefined ? undefined : fillTemplate(target.fillsAs, year), row: row.row, location: locate(row),
      texts: {}, needs: new Set(), named: false,
    };
    for (const segment of found.segments) {
      if (segment.ref !== undefined) candidate.refs[segment.field] = segment.ref;
      else candidate.values[segment.field] = segment.value;
    }
    for (const need of target.createNeeds ?? []) {
      const spec = target.fields.find((field) => field.column === need.column);
      if (!spec) continue;
      const reading = readField(row, target, spec, found.display);
      if (reading.text === '' || reading.unknownList) continue;
      candidate.values[spec.field] = reading.value;
      candidate.texts[spec.field] = reading.text;
      candidate.needs.add(spec.field);
    }
    for (const field of target.stamps ?? []) candidate.values[field] = world.now ?? null;
    if (target.createNote) candidate.values[target.createNote.field] = fillTemplate(target.createNote.text, { location: locate(row) });
    candidates.set(found.unit, candidate);
    return candidate;
  }

  const isBlocking = (target: ImportTargetSpec): boolean => target.blocking ?? target.required === true;
  const deletedMessage = (target: ImportTargetSpec, found: Extract<Resolved, { kind: 'deleted' }>): string =>
    say(profile.messages?.[`DELETED_${spaceOf(target)}`] !== undefined ? `DELETED_${spaceOf(target)}` : 'DELETED', {
      phrase: say('DELETED_WORD') + (clean(found.rec.values._deletedOn) !== '' ? say('DELETED_ON', { day: clean(found.rec.values._deletedOn).slice(0, 10) }) : '')
        + (clean(found.rec.values._deletedBy) !== '' ? say('DELETED_BY', { user: clean(found.rec.values._deletedBy) }) : ''), field: columnLabel(target.match.find((part) => part.column)?.column), key: found.written || found.display, kind: target.label.toLowerCase(), display: found.display });

  // R-IMP-22: a record to create takes what its creation needs from any row that names it, refused or not.
  for (const row of rows) {
    for (const target of profile.targets.filter(isBlocking)) {
      const found = resolve(row, target);
      if (found.kind === 'new' && creatable(row, target)) candidateOf(row, target, found);
    }
  }
  // First pass: which rows are valid. A row is refused as a whole when a record it cannot do without is.
  const valid: SourceRow[] = [];
  for (const row of rows) {
    const missing = profile.columns.find((column) => column.requiredValue !== undefined && reader.read(row, column.key).text === '');
    if (missing) { error(row, fillTemplate(missing.requiredValue!, { column: missing.label })); continue; }
    let sound = true;
    for (const target of profile.targets.filter(isBlocking)) {
      const found = resolve(row, target);
      if (found.kind === 'none') {
        if (target.required) { error(row, say('ROW_REQUIRED', { column: columnLabel(target.match.find((part) => part.column)?.column) })); sound = false; }
      } else if (found.kind === 'deleted') {
        error(row, deletedMessage(target, found)); sound = false;
      } else if (found.kind === 'new') {
        const made = creatable(row, target) ? candidateOf(row, target, found) : say('UNKNOWN_RECORD', { label: recordLabel(target.label, found.display) });
        if (typeof made === 'string') { error(row, made); sound = false; }
        if (made === null) sound = false;
      }
      if (!sound) break;
    }
    if (sound) valid.push(row);
  }

  // Second pass: what the valid rows ask, record by record, in the order of the profile.
  for (const row of valid) {
    for (const target of profile.targets) {
      if (target.when && target.when.every((column) => reader.read(row, column).text === '')) continue;
      const found = resolve(row, target);
      if (found.kind === 'none' || blocked.has(found.unit)) continue;
      if (found.kind === 'deleted') {
        blocked.add(found.unit);
        error(row, deletedMessage(target, found));
      } else if (found.kind === 'existing') {
        touched.set(found.unit, { target: spaceOf(target), label: recordLabel(target.label, found.display) });
        if (target.held) result.recordFill(target.held.label, 'same');
        if (target.update !== false) for (const spec of target.fields) noteChange(row, target, found, spec);
      } else if (creatable(row, target)) {
        const made = candidateOf(row, target, found);
        if (made === null) continue;
        if (typeof made === 'string') { blocked.add(found.unit); error(row, made); continue; }
        if (!made.named) Object.assign(made, { named: true, row: row.row, location: locate(row) });
        for (const spec of target.fields) if (!made.needs.has(spec.field) || made.row !== row.row) fillNew(row, target, made, spec, found.display);
      } else if (target.held) {
        compareHeld(row, target, found);
      } else if (target.create === false) {
        blocked.add(found.unit);
        error(row, say('UNKNOWN_RECORD', { label: recordLabel(target.label, found.display) }));
      }
    }
  }

  /** R-IMP-14: what the file says of siblings an import never changes is compared, and a difference is a warning. */
  function compareHeld(row: SourceRow, target: ImportTargetSpec, found: Extract<Resolved, { kind: 'new' }>): void {
    const held = target.held!;
    const wanted = found.segments.find((segment) => segment.field === held.field);
    const heldPart = target.match.find((part) => part.field === held.field);
    const heldOwner = heldPart?.target !== undefined ? targetOf(heldPart.target) : undefined;
    const named = heldOwner ? resolve(row, heldOwner) : undefined;
    const fileCode = clean(reader.read(row, heldPart?.column).text) || (named && named.kind !== 'none' ? named.written : found.written);
    const group = found.segments.filter((segment) => held.group.includes(segment.field));
    const siblings = world.records(target.entity).filter((rec) => !rec.deleted && group.every((segment) => segment.ref === undefined && clean(rec.values[segment.field]) === clean(segment.value)));
    const codes: string[] = [];
    for (const sibling of siblings) {
      const code = world.text(target.entity, held.field, sibling.values[held.field]);
      if (normalizeCode(code) !== '' && !codes.some((known) => normalizeCode(known) === normalizeCode(code))) codes.push(code);
    }
    const fileKey = normalizeCode(fileCode) || normalizeCode(world.text(target.entity, held.field, wanted?.value));
    const outcome = fileKey === '' ? 'nothing' : codes.some((code) => normalizeCode(code) === fileKey) ? 'same' : 'different';
    result.recordFill(held.label, outcome);
    if (outcome !== 'different') return;
    const owner = found.display.split('|').slice(0, -1).join('|') || found.display;
    const fileText = fileCode || world.text(target.entity, held.field, wanted?.value);
    warn(row, `SUP|${target.key}`, held.head, held.lead, say('HELD_GAP', { key: owner, held: codes.length > 0 ? codes.join(', ') : say('HELD_NONE'), value: fileText }));
  }

  for (const column of profile.columns) {
    const feeds = profile.targets.some((target) => target.fields.some((field) => field.column === column.key));
    if (feeds && rows.length > 0 && !(column.key in rows[0]!.cells)) result.addMissingColumn(column.label);
  }
  for (const candidate of candidates.values()) {
    const target = profile.targets.find((known) => spaceOf(known) === candidate.target);
    for (const spec of target?.fields ?? []) {
      if (spec.list?.whenBlank !== 'first' || candidate.values[spec.field] !== undefined) continue;
      const first = world.list(candidate.entity, spec.field)?.active[0];
      if (first !== undefined) candidate.values[spec.field] = first;
    }
  }
  const order = (key: string): number => profile.targets.findIndex((target) => spaceOf(target) === key);
  const creations = [...candidates.values()].filter((candidate) => candidate.named)
    .sort((a, b) => order(a.target) - order(b.target))
    .map((made): PlannedCreation => ({
      unit: made.unit, target: made.target, entity: made.entity, label: made.label, values: made.values, refs: made.refs, then: made.then,
      fills: made.fills, fillsAs: made.fillsAs, row: made.row, location: made.location,
    }));
  result.rowsRead = rows.length;
  result.rowsEligible = valid.length;
  const lines = rows.map((row): PlannedLine => ({
    row: row.row, notes: notes.get(row.row) ?? [],
    status: !valid.includes(row) ? 'refused' : creations.some((creation) => creation.row === row.row) ? 'create' : changes.some((change) => change.row === row.row) ? 'update' : 'same',
  }));
  return { profile, source, result, creations, changes, touched, lines };
}
