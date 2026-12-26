// Export and import of ONE referential as a text table (tab, ";" or ","):
// the header row names the fields by their labels, each line is a record. The
// import creates what is new and updates what exists — matched by the business
// key of the entity — in ONE gesture; the lines it cannot read are named. An
// empty cell changes nothing (default of the field, or the value held).
import { ok, refused, type GestureInfo, type Rec, type Result } from '../../domain/model/records';
import type { EntityDef, FieldDef } from '../../domain/model/schema';
import { sameValue } from '../../domain/data/values';
import { editText } from '../../domain/records/entry';
import { orderBySort, sortFieldOf } from '../../domain/records/listing';
import { refOptions } from '../../domain/records/refs';
import { isSystemManaged, readDraft } from '../../domain/records/validate';
import { parseTable, tableText } from '../../domain/referentials/table-text';
import { normalizeKey } from '../../domain/util/text';
import type { ReferentialServices } from './context';

/** The fields a transfer carries: what the user can write, plus the readable id of a coded entity. */
export function transferFields(def: EntityDef): FieldDef[] {
  return def.fields.filter((field) => field.kind !== 'json' && field.options?.hidden !== true && (!isSystemManaged(field) || (field.key === 'id' && def.idSpec?.kind === 'code')));
}

const entryContext = (services: ReferentialServices) => ({
  lists: services.lists,
  refs: (field: FieldDef) => refOptions(services.store, field),
});

/** The referential as a table of texts: what the import reads back to the same values. */
export function exportReferential(services: ReferentialServices, entity: string, separator = '\t'): Result<{ name: string; text: string; rows: number }> {
  const def = services.store.entityDef(entity);
  if (!def) return refused({ code: 'UNKNOWN_ENTITY', entity, message: `Unknown list: ${entity}.`, params: { entity } });
  const fields = transferFields(def);
  const ctx = entryContext(services);
  const recs = orderBySort(services.store.table(entity).all().filter((rec) => !services.store.isHidden(entity, rec.id)), sortFieldOf(def)?.key);
  const rows = [fields.map((field) => field.label), ...recs.map((rec) => fields.map((field) => editText(field, rec[field.key], ctx)))];
  return ok({ name: def.labelPlural ?? def.label, text: tableText(rows, separator), rows: recs.length });
}

export interface ImportOutcome { created: number; updated: number; unchanged: number; refused: string[] }

function matchOf(services: ReferentialServices, def: EntityDef, values: Record<string, unknown>): Rec | undefined {
  const table = services.store.table(def.key);
  if (typeof values.id === 'string' && values.id !== '') return table.get(values.id);
  const key = def.businessKey ?? (def.titleField ? [def.titleField] : []);
  if (key.length === 0 || key.some((name) => values[name] === undefined || values[name] === null || values[name] === '')) return undefined;
  return table.byKey(Object.fromEntries(key.map((name) => [name, values[name]])));
}

/** Reads the table and writes it: all the readable lines in one gesture, or nothing when the kernel refuses one. */
export function importReferential(services: ReferentialServices, entity: string, text: string, gesture?: GestureInfo): Result<ImportOutcome> {
  const def = services.store.entityDef(entity);
  if (!def) return refused({ code: 'UNKNOWN_ENTITY', entity, message: `Unknown list: ${entity}.` });
  const rows = parseTable(text);
  if (rows.length < 2) return refused({ code: 'IMPORT_EMPTY', entity, message: 'Nothing to import: the table needs a header row and at least one line.' });
  const fields = transferFields(def);
  const header = rows[0]!.map((cell) => fields.find((field) => normalizeKey(field.label) === normalizeKey(cell) || normalizeKey(field.key) === normalizeKey(cell)));
  if (!header.some((field) => field !== undefined)) {
    return refused({ code: 'IMPORT_NO_COLUMN', entity, message: `No column of the table is a field of ${def.labelPlural ?? def.label}.`, params: { entity: def.labelPlural ?? def.label } });
  }
  const ctx = entryContext(services);
  const outcome: ImportOutcome = { created: 0, updated: 0, unchanged: 0, refused: [] };
  const writes: { id?: string; values: Record<string, unknown> }[] = [];
  rows.slice(1).forEach((cells, index) => {
    const draft: Record<string, unknown> = {};
    // An empty cell changes nothing: a new record takes the default of the field, an existing one keeps its value.
    header.forEach((field, column) => { if (field && field.key !== 'id' && (cells[column] ?? '').trim() !== '') draft[field.key] = cells[column]!; });
    const idColumn = header.findIndex((field) => field?.key === 'id');
    const typedId = idColumn >= 0 ? (cells[idColumn] ?? '').trim() : '';
    const probe = readDraft(def, draft, ctx);
    const existing = matchOf(services, def, { ...probe.values, id: typedId });
    const reading = existing ? readDraft(def, draft, { ...ctx, before: existing }) : probe;
    if (reading.problems.length > 0) {
      outcome.refused.push(`Line ${index + 2}: ${reading.problems.map((problem) => problem.message).join(' ')}`);
      return;
    }
    if (existing) {
      const patch = Object.fromEntries(Object.entries(reading.values).filter(([key, value]) => !sameValue(existing[key], value) && !(isBlankValue(value) && isBlankValue(existing[key]))));
      if (Object.keys(patch).length === 0) outcome.unchanged += 1;
      else writes.push({ id: existing.id, values: patch });
    } else writes.push({ values: typedId !== '' ? { ...reading.values, id: typedId } : reading.values });
  });
  if (writes.length === 0) return ok(outcome);
  const written = services.store.tryTx(gesture ?? { label: `Import ${def.labelPlural ?? def.label}` }, (w) => {
    for (const write of writes) {
      if (write.id !== undefined) w.update(entity, write.id, write.values);
      else w.insert(entity, write.values);
    }
  });
  if (!written.ok) return written;
  outcome.created = writes.filter((write) => write.id === undefined).length;
  outcome.updated = writes.length - outcome.created;
  return ok(outcome);
}

const isBlankValue = (value: unknown): boolean => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
