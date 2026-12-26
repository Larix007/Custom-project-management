// The use cases of an import: a source read into rows under the columns of a
// profile, the plan shown before anything is written, then the writing as ONE
// gesture of the history, through the store and its rules: what a form or a
// grid would refuse is refused here too, record by record, and reported
// (F-IMP-01..03, R-IMP-11, R-IMP-21).
import {
  buildPlan, ENGINE_MESSAGES, finishPlan, findHeaders, initialChoices, mappedRows, missingColumns, pickSheet, plannedWrites, settled, suggestMapping, unpivot, withShared,
  type ColumnMapping, type HeaderMatch, type ImportChoices, type ImportColumnSpec, type ImportPlan, type ImportProfileSpec, type SourceRow, type SourceSheet,
} from '../../domain/imports';
import type { ImportTargetSpec } from '../../domain/imports/profile';
import { ok, type Rec, type Result } from '../../domain/model/records';
import { today } from '../../domain/util/dates';
import { fillTemplate } from '../../domain/util/text';
import { refusalText } from '../i18n/i18n';
import type { FileGateway } from '../ports/files';
import type { KernelServices } from '../ports/services';
import type { Writer } from '../ports/store';
import { worldOf } from './world';

export interface PreparedImport {
  profile: ImportProfileSpec;
  fileName: string;
  sheets: SourceSheet[];
  sheet: SourceSheet;
  headers: HeaderMatch | null;
  mapping: ColumnMapping;
  rows: SourceRow[];
  /** The required columns no header of the file feeds. */
  missing: ImportColumnSpec[];
}

/** A source under a profile: the sheet that carries its headers, the mapping it starts with, its rows. */
export function prepareImport(
  profile: ImportProfileSpec, sheets: readonly SourceSheet[], fileName: string,
  given: { remembered?: ColumnMapping; mapping?: ColumnMapping; sheet?: string; /** By column: the value of every row when the file does not carry the column (R-IMP-24). */ shared?: Readonly<Record<string, string>> } = {},
): PreparedImport | null {
  const offered = given.sheet !== undefined ? sheets.filter((sheet) => sheet.name === given.sheet) : sheets;
  let picked = pickSheet(offered.length > 0 ? offered : sheets, profile);
  if (!picked) return null;
  if (profile.matrix && picked.headers) {
    const sheet = unpivot(picked.sheet, picked.headers.row - 1 < 1 ? 1 : picked.headers.row - 1, profile.matrix);
    picked = { sheet, headers: findHeaders(sheet, profile) };
  }
  const mapping = given.mapping ?? suggestMapping(profile, picked.headers, given.remembered);
  const shared = Object.fromEntries(Object.entries(given.shared ?? {}).filter(([key, value]) => value !== '' && (mapping[key] ?? '') === ''));
  const rows = picked.headers ? withShared(mappedRows(picked.sheet, picked.headers, mapping), shared) : [];
  return { profile, fileName, sheets: [...sheets], sheet: picked.sheet, headers: picked.headers, mapping, rows, missing: missingColumns(profile, mapping).filter((column) => !(column.key in shared)) };
}

/**
 * What is remembered of a mapping for the next file: the headers chosen, and the "none" the user chose although the file had a
 * header for the column. A column this file simply did not carry says nothing of the next one (R-IMP-24).
 */
export function mappingToRemember(prepared: Pick<PreparedImport, 'mapping' | 'headers'>): ColumnMapping {
  return Object.fromEntries(Object.entries(prepared.mapping).filter(([key, header]) => header !== '' || (prepared.headers !== null && key in prepared.headers.indexes)));
}

type Services = Pick<KernelServices, 'store' | 'lists' | 'i18n' | 'clock'>;

const yearOf = (services: Pick<KernelServices, 'clock'>): number => Number(today(services.clock).slice(0, 4));

function plan(services: Services, prepared: PreparedImport, year: number | undefined): ImportPlan {
  const world = worldOf(services, services.store, year ?? yearOf(services), services.clock());
  // The sentences of the engine in the language of the interface; the English table of the domain when a host carries no text.
  const say = (code: string, params?: Record<string, unknown>): string => {
    const text = services.i18n.t(`imports.msg.${code}`, params);
    return text === `imports.msg.${code}` ? fillTemplate(ENGINE_MESSAGES[code] ?? code, params) : text;
  };
  const built = buildPlan(prepared.profile, prepared.rows, world, { book: prepared.fileName, sheet: prepared.sheet.name }, say);
  built.result.source = `${prepared.fileName} / ${prepared.sheet.name}`;
  return built;
}

/** What the import would do with these choices: nothing is written. */
export function previewImport(services: Services, prepared: PreparedImport, choices: ImportChoices = initialChoices(prepared.profile), year?: number): ImportPlan {
  const built = plan(services, prepared, year);
  finishPlan(built, choices);
  return built;
}

export interface ImportOutcome {
  plan: ImportPlan;
  title: string;
  status: string;
  report: string;
  /** Records created and records changed. */
  created: number;
  changed: number;
  /** Records the store refused. */
  refused: number;
}

/**
 * Writes the import as one gesture: every record is its own transaction of the group, so a record
 * the rules refuse is left out with its reason while the others are written; one history entry undoes it all.
 */
export function commitImport(services: Services, prepared: PreparedImport, choices: ImportChoices = initialChoices(prepared.profile), year?: number): Result<ImportOutcome> {
  const built = plan(services, prepared, year);
  const writes = plannedWrites(built, choices);
  const refusedUnits = new Map<string, string>();
  const ids = new Map<string, string>();
  let changed = 0;
  const gesture = { label: prepared.profile.gesture ?? services.i18n.t('imports.gesture.import', { label: prepared.profile.label }) };
  const notWritten = (location: string, label: string, field: string, problem = built.result.say('LINK_MISSING')): void =>
    built.result.addWarning(built.result.say('LINK_REFUSED', { location, label, field, problem }));
  const fieldLabelOf = (target: string, field: string): string => {
    const spec = prepared.profile.targets.find((candidate) => candidate.key === target)?.fields.find((candidate) => candidate.field === field);
    return spec?.label ?? prepared.profile.columns.find((column) => column.key === spec?.column)?.label ?? field;
  };
  const run = (): void => {
    for (const creation of writes.creations) {
      const refs = Object.entries(creation.refs);
      if (refs.some(([, unit]) => !ids.has(unit))) continue;
      const values = { ...creation.values, ...Object.fromEntries(refs.map(([field, unit]) => [field, ids.get(unit)])) };
      const written = services.store.tryTx(gesture, (w) => w.insert(creation.entity, values).id);
      if (!written.ok) { refusedUnits.set(creation.unit, refusalText(services.i18n, written.refusal)); continue; }
      ids.set(creation.unit, written.value);
      // What closes a record is written once it exists, as a change of its own: the rules of a closing apply (R-IMP-19).
      const then = creation.then ? services.store.tryTx(gesture, (w) => void w.update(creation.entity, written.value, creation.then!)) : undefined;
      if (then && !then.ok) refusedUnits.set(creation.unit, refusalText(services.i18n, then.refusal));
    }
    // R-IMP-24: what the rules made of a line while the lines under it were written (closed with its first sub-task) is put back to what the file says.
    for (const owner of new Set(writes.creations.flatMap((creation) => Object.values(creation.refs)))) {
      const creation = writes.creations.find((candidate) => candidate.unit === owner);
      const id = ids.get(owner);
      const stored = creation && id !== undefined ? services.store.table(creation.entity).get(id) : undefined;
      if (!creation || !stored) continue;
      const read = prepared.profile.targets.find((target) => target.key === creation.target)?.fields.map((field) => field.field) ?? [];
      const moved = read.filter((field) => creation.values[field] !== undefined && stored[field] !== creation.values[field]);
      if (moved.length > 0) services.store.tryTx(gesture, (w) => void w.update(creation.entity, id!, Object.fromEntries(moved.map((field) => [field, creation.values[field]]))));
    }
    // R-IMP-24: the links between records once they all exist; one the rules refuse leaves its record as it is, and is said.
    for (const creation of writes.creations) {
      const id = ids.get(creation.unit);
      if (id === undefined) continue;
      for (const [field, value] of Object.entries(creation.later ?? {})) {
        const known = settled(value, (unit) => ids.get(unit));
        const written = known === undefined ? undefined : services.store.tryTx(gesture, (w) => void w.update(creation.entity, id, { [field]: known }));
        if (written?.ok) continue;
        notWritten(creation.location, creation.label, fieldLabelOf(creation.target, field), written ? refusalText(services.i18n, written.refusal) : undefined);
      }
    }
    for (const [unit, changes] of writes.changes) {
      const first = changes[0]!;
      const known = changes.map((change) => ({ change, value: settled(change.value, (one) => ids.get(one)) }));
      for (const { change, value } of known) if (value === undefined) notWritten(change.location, change.label, change.fieldLabel);
      const kept = known.filter(({ value }) => value !== undefined);
      if (kept.length === 0) continue;
      const patch = Object.assign({}, ...kept.map(({ change, value }) => ({ ...change.also, [change.field]: value }))) as Record<string, unknown>;
      // R-IMP-16: a target that admits one record per key loses the others when one is written.
      const sole = prepared.profile.targets.find((target) => target.sole && target.entity === first.entity);
      const written = services.store.tryTx(gesture, (w) => { if (!sole || !keepSole(w, sole, first.id, patch)) w.update(first.entity, first.id, patch); });
      if (!written.ok) { refusedUnits.set(unit, refusalText(services.i18n, written.refusal)); continue; }
      changed += 1;
      // R-IMP-20: a value the record did not take, a rule of the store deciding its field, is said.
      const after = services.store.table(first.entity).get(first.id);
      for (const change of changes) {
        const spec = prepared.profile.targets.find((target) => target.key === change.target)?.fields.find((field) => field.field === change.field);
        if (!spec?.notTaken || !after || after[change.field] === change.value) continue;
        built.result.addWarning(`${change.location}: ${fillTemplate(spec.notTaken, { field: change.fieldLabel, value: change.after, label: change.label })}`);
      }
    }
  };
  if (writes.creations.length > 0 || writes.changes.size > 0) services.store.group(gesture, run);
  finishPlan(built, choices, refusedUnits);
  return ok({
    plan: built, title: built.result.title(), status: built.result.statusLine(), report: built.result.buildReport(),
    created: ids.size, changed, refused: refusedUnits.size,
  });
}

/**
 * The record about to be written stays alone under its key: the others leave. When one of them already says what the
 * file says, that one stays as it was and the record leaves instead (`true`: nothing more to write).
 */
function keepSole(w: Writer, target: ImportTargetSpec, id: string, patch: Readonly<Record<string, unknown>>): boolean {
  const table = w.table(target.entity);
  const record = table.get(id);
  if (!record) return false;
  const keys = target.match.map((part) => part.field);
  const others = table.all().filter((other: Rec) => other.id !== id && keys.every((field) => (other[field] ?? null) === (record[field] ?? null)));
  const twin = others.find((other) => Object.entries(patch).every(([field, value]) => (other[field] ?? null) === (value ?? null)));
  for (const other of others) if (other !== twin) w.remove(target.entity, other.id);
  if (twin) w.remove(target.entity, id);
  return twin !== undefined;
}

/** The report as a text file: its title, how the import went, then the log. */
export function reportText(outcome: Pick<ImportOutcome, 'title' | 'status' | 'report'>): string {
  return `${outcome.title}\n${outcome.status}\n\n${outcome.report}\n`;
}

/** Hands the report to the user as a file named after the profile and the day. */
export function exportReport(files: Pick<FileGateway, 'saveText'>, services: Pick<KernelServices, 'clock'>, profile: ImportProfileSpec, outcome: Pick<ImportOutcome, 'title' | 'status' | 'report'>): string {
  const fileName = `import-${profile.id}-${today(services.clock)}.txt`;
  files.saveText(fileName, reportText(outcome), 'text/plain');
  return fileName;
}
