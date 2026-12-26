// The plan of an import: every row of the file matched to the records it
// names, what would be created, filled, replaced or cleared, and every refusal
// with its row. Nothing is written here. Generalises the Tracker's
// Imp_WatsPlan: the first row that speaks of a record wins, a refused row
// gives nothing but may name what a valid row creates (R-IMP-04..R-IMP-16, R-IMP-22).
import { clean, fillTemplate, normalizeCode } from '../util/text';
import { classifyChange, decideFill, fallbackValue, recordLabel, sourceLocation } from './diff';
import { isUnit, namedPieces, numberedRows } from './lines';
import { createMatcher, spaceOf, type Resolved } from './matching';
import type { ImportFieldSpec, ImportProfileSpec, ImportTargetSpec } from './profile';
import { matchingPersons, personName, RowReader, type CellReading, type ImportWorld, type SourceInfo, type WorldRecord } from './reading';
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
  /** What is written once every record of the import exists: the links between them (R-IMP-24). */
  later?: Record<string, unknown>;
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

interface Candidate extends PlannedCreation { texts: Record<string, string>; needs: Set<string>; named: boolean }
interface Reading { text: string; value: unknown; refused: boolean; present: boolean; unknownList?: boolean }

const differs = (a: string, b: string): boolean => a.trim().toLowerCase() !== b.trim().toLowerCase();

export function buildPlan(profile: ImportProfileSpec, given: readonly SourceRow[], world: ImportWorld, source: SourceInfo, fallback?: Say): ImportPlan {
  const say = sayWith(profile.messages, fallback);
  const rows = numberedRows(given, profile.numbering);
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
  const year = { year: world.year };
  const columnLabel = (key: string | undefined): string => profile.columns.find((column) => column.key === key)?.label ?? key ?? '';
  const fieldLabel = (spec: ImportFieldSpec): string => fillTemplate(spec.label ?? columnLabel(spec.column), year);
  const candidates = new Map<string, Candidate>();
  const touched = new Map<string, { target: string; label: string }>();
  const blocked = new Set<string>();
  const seen = new Map<string, string>();
  const changes: PlannedChange[] = [];
  const readings = new Map<string, Reading>();
  const onceNotes = new Set<string>();

  const { resolve, named } = createMatcher({
    profile, rows, world, reader, blocked,
    lookupMissing: (target, part) => {
      if (onceNotes.has(`${target.key}|${part.code}`)) return;
      onceNotes.add(`${target.key}|${part.code}`);
      result.addWarning(say('LOOKUP_MISSING', { label: target.labelPlural ?? target.label, code: part.code, fields: target.fields.map(fieldLabel).join(', ') }));
    },
  });

  /** The value a row gives to a field of a record, read once. */
  function readField(row: SourceRow, target: ImportTargetSpec, spec: ImportFieldSpec, display: string): Reading {
    const memoKey = `${row.row}|${target.key}|${spec.field}`;
    const known = readings.get(memoKey);
    if (known) return known;
    const cell = reader.read(row, spec.column);
    let reading: Reading = { text: '', value: null, refused: cell.refused, present: cell.present };
    if (spec.target !== undefined || spec.names !== undefined) {
      reading = readNamed(row, target, spec, cell);
    } else if (cell.text !== '') {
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

  /** R-IMP-24: a cell that names records: the record another target of the row names, or other lines and records of the same target. */
  function readNamed(row: SourceRow, target: ImportTargetSpec, spec: ImportFieldSpec, cell: CellReading): Reading {
    const blank: Reading = { text: '', value: null, refused: cell.refused, present: cell.present };
    const valueOf = (found: Resolved): unknown => (found.kind === 'existing' ? found.rec.id : found.kind === 'new' ? { unit: found.unit } : null);
    const textOf = (found: Resolved, typed: string): string => (found.kind === 'existing' ? world.text(target.entity, spec.field, found.rec.id) : typed);
    if (spec.target !== undefined) {
      const owner = targetOf(spec.target);
      const found: Resolved = owner ? resolve(row, owner) : { kind: 'none' };
      if (cell.text === '' || found.kind === 'none') return blank;
      if (found.kind === 'deleted' || (found.kind === 'new' && owner!.create === false)) return { ...blank, refused: true };
      return { ...blank, text: textOf(found, cell.text), value: valueOf(found) };
    }
    const many = spec.names === 'many';
    if (cell.text === '') {
      const over = many || cell.present || row.above === undefined ? undefined : rows.find((other) => other.row === row.above);
      const found = over && resolve(over, target);
      if (!found || found.kind === 'none' || found.kind === 'deleted') return { ...blank, present: cell.present || (!many && row.above === null), refused: cell.refused || over !== undefined };
      return { ...blank, text: textOf(found, found.written), value: valueOf(found), present: true };
    }
    const byCode = (piece: string): SourceRow | undefined => rows.find((other) => other.code !== undefined && other.code.toLowerCase() === piece.toLowerCase());
    const found: Resolved[] = [];
    const texts: string[] = [];
    for (const piece of namedPieces(cell.text, many, (code) => byCode(code) !== undefined, (name) => named(row, target, name).length > 0)) {
      const line = byCode(piece);
      const hits = line ? [resolve(line, target)] : named(row, target, piece);
      const hit = hits.length === 1 ? hits[0]! : undefined;
      if (!hit || hit.kind === 'none' || hit.kind === 'deleted') {
        const problem = say(hits.length > 1 ? 'NAMED_MANY' : 'NAMED_NONE', { value: piece, kind: target.label.toLowerCase(), count: hits.length });
        reader.refuseEntry(row, spec.column!, problem);
        note(row, `${columnLabel(spec.column)}: ${problem}`);
        return { ...blank, refused: true };
      }
      found.push(hit);
      texts.push(textOf(hit, line ? hit.written : piece));
    }
    return { ...blank, text: texts.join('; '), value: many ? found.map(valueOf) : valueOf(found[0]!) };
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
    // The same records in another order are the same value.
    const held = found.rec.values[spec.field];
    const alike = spec.names === 'many' && Array.isArray(held) && Array.isArray(reading.value) && held.length === reading.value.length && reading.value.every((item) => held.includes(item));
    const kind = classifyChange(current, alike ? current : reading.text, { clearable: spec.clearable === true, columnPresent: reading.present, refused: reading.refused });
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
      if (spec.names === 'many') candidate.later = { ...candidate.later, [spec.field]: reading.value };
      else if (isUnit(reading.value)) candidate.refs[spec.field] = reading.value.unit;
      else if (spec.sets) candidate.then = { ...candidate.then, [spec.field]: reading.value, [spec.sets.field]: spec.sets.value };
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

  const unknownRecord = (target: ImportTargetSpec, found: Extract<Resolved, { kind: 'new' }>): string =>
    say(found.many !== undefined ? 'MANY_RECORDS' : 'UNKNOWN_RECORD', { label: recordLabel(target.label, found.display), count: found.many });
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
        const made = creatable(row, target) ? candidateOf(row, target, found) : unknownRecord(target, found);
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
        error(row, unknownRecord(target, found));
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
    // The numbers of the lines say under which line each one stands: the column that names it is not missed.
    const numbered = rows.some((row) => row.code !== undefined);
    const feeds = profile.targets.some((target) => target.fields.some((field) => field.column === column.key && !(numbered && field.names === 'one')));
    if (feeds && rows.length > 0 && !rows.some((row) => column.key in row.cells)) result.addMissingColumn(column.label);
  }
  for (const candidate of candidates.values()) {
    const target = profile.targets.find((known) => spaceOf(known) === candidate.target);
    for (const spec of target?.fields ?? []) {
      if (spec.list?.whenBlank !== 'first' || candidate.values[spec.field] !== undefined) continue;
      const first = world.list(candidate.entity, spec.field)?.active[0];
      if (first !== undefined) candidate.values[spec.field] = first;
    }
  }
  /** A record is created after the one it stands under; a loop of the file is cut and said. */
  function ownersFirst(list: Candidate[]): Candidate[] {
    const out: Candidate[] = [];
    const open = new Set<Candidate>();
    const visit = (candidate: Candidate): void => {
      if (out.includes(candidate)) return;
      open.add(candidate);
      for (const [field, unit] of Object.entries(candidate.refs)) {
        const owner = list.find((other) => other.unit === unit);
        if (!owner) continue;
        if (!open.has(owner)) { visit(owner); continue; }
        delete candidate.refs[field];
        result.addWarning(`${candidate.location}: ${say('NAMED_LOOP', { label: candidate.label, other: owner.label })}`);
      }
      open.delete(candidate);
      out.push(candidate);
    };
    list.forEach(visit);
    return out;
  }
  const order = (key: string): number => profile.targets.findIndex((target) => spaceOf(target) === key);
  const ordered = ownersFirst([...candidates.values()].filter((candidate) => candidate.named).sort((a, b) => order(a.target) - order(b.target)));
  const creations = ordered
    .map((made): PlannedCreation => ({
      unit: made.unit, target: made.target, entity: made.entity, label: made.label, values: made.values, refs: made.refs, then: made.then, later: made.later,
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
