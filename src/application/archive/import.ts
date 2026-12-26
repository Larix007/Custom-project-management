// Import Archive (F-IMP-22): a project archive read, checked against the
// workspace, shown before anything is written, then brought back with every
// row of its tables — parents first, in ONE gesture that Undo takes back.
import { documentIssue, fileSizeIssue, newerSchemaIssue, rowCountOf, type ArchiveDocument, type ArchiveTable } from '../../domain/archive/format';
import { tableNameOf } from '../../domain/archive/options';
import { projectRows } from '../../domain/archive/perimeter';
import { isDeleted } from '../../domain/data/deleted';
import { COMMENT_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Rec, type Refusal, type Result } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { cappedList, clean, normalizeCode } from '../../domain/util/text';
import type { BundleCodec, BundleEntry } from '../ports/attachments';
import type { Library } from '../documents/library';
import { offLevelNotice } from '../work/off-level';
import { archiveContext, refusalOf, say, wordsOf, type ArchiveContext, type ArchiveServices } from './context';
import { ARCHIVE_MEMBER, FILES_FOLDER } from './export';
import { readTables, readerOver, resolveLinks, type ReadTable, type WaitingLink } from './reading';
import { applyUpgrades } from './upgrades';

const MAX_LISTED = 5;

export interface ArchiveSource {
  fileName: string;
  doc: unknown;
  files: BundleEntry[];
}

export interface ImportPlan {
  fileName: string;
  /** "P1 - Name". */
  label: string;
  tables: ReadTable[];
  comments: Record<string, unknown>[];
  files: BundleEntry[];
  /** Ids of the file already used here: the rows that carry them come back under new ids. */
  renumbered: Set<string>;
  /** R-DAT-49: the records the rows cannot come back without and the workspace does not hold: created first, in the same gesture. */
  brought: BroughtTarget[];
  notes: string[];
  counts: { table: string; rows: number }[];
  rowCount: number;
  question: string;
}

/** A target created with the import: its values, the id the file gave it (kept when free), and the rows that name it. */
export interface BroughtTarget {
  entity: string;
  number: string;
  id: string;
  values: Record<string, unknown>;
  rows: { rec: Rec; field: string }[];
}

/** R-DAT-49: one target per number the waiting rows name, with the values the pack gives a record created this way. */
function broughtTargets(context: ArchiveContext, waiting: readonly WaitingLink[]): BroughtTarget[] {
  const byNumber = new Map<string, BroughtTarget>();
  for (const link of waiting) {
    const relink = context.options.relink.find((item) => item.entity === link.entity);
    if (!relink?.create) continue;
    const key = `${link.entity}\u0000${normalizeCode(link.number)}`;
    let target = byNumber.get(key);
    if (!target) {
      const values: Record<string, unknown> = { [relink.numberField]: link.number };
      for (const [field, text] of Object.entries(relink.create)) values[field] = text.split('{number}').join(link.number);
      target = { entity: link.entity, number: link.number, id: link.id, values, rows: [] };
      byNumber.set(key, target);
    }
    // Two ids for one number in the file: the target is created once, under an id of its own.
    if (target.id !== link.id) target.id = '';
    target.rows.push({ rec: link.rec, field: link.field });
  }
  return [...byNumber.values()];
}

const failure = (services: ArchiveServices, context: ArchiveContext | null, code: string, params: Record<string, unknown>, fileName: string): Refusal => {
  const message = say(services.i18n, `refusal.${code}`, { ...(context ? wordsOf(context) : {}), ...params });
  return { code, params, message: `${message}\n\n${say(services.i18n, 'archive.nothing')}\n${say(services.i18n, 'archive.file', { file: fileName })}` };
};

/** The document of a picked file: a JSON text, or the bundle that carries it beside the files of its documents. */
export function readArchiveFile(services: ArchiveServices, bundles: BundleCodec | undefined, picked: { name: string; bytes: Uint8Array }): Result<ArchiveSource> {
  const context = archiveContext(services);
  const size = fileSizeIssue(picked.bytes.length);
  if (size) return refused(failure(services, context, size.code, { file: picked.name }, picked.name));
  let bytes = picked.bytes;
  let files: BundleEntry[] = [];
  if (bundles?.recognises(bytes)) {
    const entries = bundles.unpack(bytes);
    const member = entries.ok ? entries.value.find((entry) => entry.path === ARCHIVE_MEMBER) : undefined;
    if (!entries.ok || !member) {
      return refused(failure(services, context, 'ARCHIVE_BUNDLE', { reason: entries.ok ? ARCHIVE_MEMBER : entries.refusal.message }, picked.name));
    }
    bytes = member.bytes;
    files = entries.value.filter((entry) => entry.path.startsWith(FILES_FOLDER)).map((entry) => ({ path: entry.path.slice(FILES_FOLDER.length).split('/').join('\\'), bytes: entry.bytes }));
  }
  try {
    return ok({ fileName: picked.name, doc: JSON.parse(new TextDecoder().decode(bytes).replace(/^\uFEFF/, '')) as unknown, files });
  } catch {
    return refused(failure(services, context, 'ARCHIVE_NOT_JSON', {}, picked.name));
  }
}

function lines(title: string, items: [string, string[]][]): string[] {
  const kept = items.filter(([, list]) => list.length > 0);
  return kept.length === 0 ? [] : [`${title}\n${kept.map(([table, list]) => `- ${table}: ${list.join(', ')}`).join('\n')}`];
}

const labelOf = (services: ArchiveServices, entity: string): string => {
  const def = services.store.entityDef(entity);
  return services.i18n.has(`entity.${entity}.plural`) ? services.i18n.t(`entity.${entity}.plural`) : (def?.labelPlural ?? def?.label ?? entity);
};

/**
 * R-IMP-86, R-IMP-87, R-IMP-88: everything that is checked before an archive comes back, and what
 * the user is shown: the rows per table, the columns ignored or left blank, the links rewritten.
 * A refusal says why and that nothing was imported.
 */
export function planImport(services: ArchiveServices, source: ArchiveSource): Result<ImportPlan> {
  const context = archiveContext(services);
  const fail = (code: string, params: Record<string, unknown> = {}): Result<never> => refused(failure(services, context, code, params, source.fileName));
  if (!context) return fail('WORKBOOK_NO_PACK');
  const issue = documentIssue(source.doc, context.options.shape);
  if (issue) return refused({ ...refusalOf(services, context, issue), message: failure(services, context, issue.code, issue.params ?? {}, source.fileName).message });
  const doc = source.doc as ArchiveDocument;
  const newer = newerSchemaIssue(doc.schemaVersion, context.options.schemaVersion);
  if (newer) return fail(newer.code, newer.params);

  const store = services.store;
  const number = doc.projectNumber.trim();
  const projects = store.table(context.projectEntity).all({ includeDeleted: true });
  const present = projects.find((rec) => rec.id === clean(doc.projectId)) ?? projects.find((rec) => normalizeCode(rec[context.options.numberField]) === normalizeCode(number));
  if (present) return fail(isDeleted(present) ? 'ARCHIVE_PROJECT_DELETED' : 'ARCHIVE_PROJECT_PRESENT', { number });

  const commentTable = doc.tables.find((table) => table.name.trim() === COMMENT_ENTITY);
  const reading = readTables(context, context.order, doc.tables.filter((table) => table !== commentTable), doc.schemaVersion);
  if (reading.twice) return fail('ARCHIVE_TABLE_RENAMED_TWICE', { table: reading.twice });
  const projectRow = reading.tables.find((table) => table.def.key === context.projectEntity)?.rows[0];
  const projectId = projectRow?.id ?? '';

  // The ids of the file: none blank, none twice; one already used here is renumbered.
  const renumbered = new Set<string>();
  const renumberedTables = new Set<string>();
  for (const table of reading.tables) {
    const key = table.def.fields.find((field) => field.key === 'id')?.export?.column ?? 'id';
    const blank = table.rows.findIndex((row) => row.id.length === 0);
    if (blank >= 0) return fail('ARCHIVE_ROW_NO_ID', { count: table.rows.filter((row) => row.id.length === 0).length, table: table.name, key, row: blank + 1 });
    const seen = new Set<string>();
    const twice = table.rows.filter((row) => seen.size === seen.add(row.id).size).map((row) => row.id);
    if (twice.length > 0) return fail('ARCHIVE_ID_TWICE', { table: table.name, key, ids: cappedList([...new Set(twice)], MAX_LISTED) });
    for (const row of table.rows) {
      if (store.table(table.def.key).get(row.id)) { renumbered.add(`${table.def.key}\u0000${row.id}`); renumberedTables.add(table.name); }
    }
  }
  // Rows of the project already here, without the project itself.
  const orphans: string[] = [];
  for (const def of context.order) {
    if (def.key === context.projectEntity) continue;
    const direct = def.fields.filter((field) => field.kind === 'ref' && field.ref === context.projectEntity);
    const count = direct.length === 0 || projectId.length === 0 ? 0
      : store.table(def.key).where((rec) => direct.some((field) => rec[field.key] === projectId), { includeDeleted: true }).length;
    if (count > 0) orphans.push(`${tableNameOf(def)} (${count})`);
  }
  if (orphans.length > 0) return fail('ARCHIVE_ROWS_PRESENT', { number, tables: orphans.join(', ') });

  const links = resolveLinks(services, context, reading, store);
  // Every row must belong to the project of the archive.
  const mine = projectRows(readerOver(store, reading, true), context.order, context.projectEntity, projectId);
  const foreign = reading.tables.map((table) => {
    const taken = new Set((mine.find((item) => item.def.key === table.def.key)?.rows ?? []).map((rec) => rec.id));
    return [table.name, table.rows.filter((row) => !taken.has(row.id)).length] as const;
  }).filter(([, count]) => count > 0);
  if (foreign.length > 0) return fail('ARCHIVE_FOREIGN_ROWS', { tables: foreign.map(([table, count]) => `${table} (${count})`).join(', ') });
  // A row that cannot be written without the record it names (a PN Level always names a part): said before anything is written.
  for (const [entity, list] of links.required) {
    return fail('ARCHIVE_MISSING_TARGETS', { entities: labelOf(services, entity), list: [...list].join(', ') });
  }
  for (const [entity, list] of links.deletedTargets) {
    return fail('ARCHIVE_DELETED_TARGETS', { entities: labelOf(services, entity), list: [...list].join(', ') });
  }

  // Values an older file does not carry.
  const notes: string[] = [];
  if (reading.ignored.length > 0) notes.push(say(services.i18n, 'archive.note.ignoredTables', { tables: reading.ignored.join(', ') }));
  notes.push(...applyUpgrades(services, context, reading.tables, doc.schemaVersion));
  for (const [entity, list] of links.missing) notes.push(say(services.i18n, 'archive.note.missing', { entities: labelOf(services, entity), list: [...list].join(', ') }));
  // R-DAT-49: what the rows cannot come back without is created with them, and said before anything is written.
  const brought = broughtTargets(context, links.waiting);
  for (const entity of new Set(brought.map((target) => target.entity))) {
    const list = brought.filter((target) => target.entity === entity).map((target) => target.number);
    notes.push(say(services.i18n, 'archive.note.brought', { count: list.length, entities: labelOf(services, entity), list: list.join(', ') }));
  }
  const sum = (map: Map<string, number>): number => [...map.values()].reduce((total, count) => total + count, 0);
  const names = (map: Map<string, unknown>): string => [...map.keys()].map((entity) => labelOf(services, entity)).join(', ');
  if (sum(links.relinked) > 0) notes.push(say(services.i18n, 'archive.note.relinked', { count: sum(links.relinked), entities: names(links.relinked) }));
  if (sum(links.cleared) > 0) notes.push(say(services.i18n, 'archive.note.cleared', { count: sum(links.cleared), entities: names(links.cleared) }));
  for (const [table, count] of links.lost) notes.push(say(services.i18n, 'archive.note.lost', { count, table }));
  if (links.aliased > 0) notes.push(say(services.i18n, 'archive.note.aliases', { count: links.aliased }));
  if (renumbered.size > 0) notes.push(say(services.i18n, 'archive.note.renumbered', { count: renumbered.size, tables: [...renumberedTables].join(', ') }));
  for (const table of reading.tables) {
    if (table.derived > 0) notes.push(say(services.i18n, 'archive.note.derived', { count: table.derived, table: table.name }));
    const unread = [...table.unread.values()].reduce((total, count) => total + count, 0);
    if (unread > 0) notes.push(say(services.i18n, 'archive.note.unread', { count: unread, table: table.name, columns: [...table.unread.keys()].join(', ') }));
  }
  const deleted = reading.tables.reduce((total, table) => total + table.rows.filter((row) => row.deleted).length, 0);
  if (deleted > 0) notes.push(say(services.i18n, 'archive.note.deleted', { count: deleted }));
  notes.push(...lines(say(services.i18n, 'archive.note.unknownColumns'), reading.tables.map((table) => [table.name, table.unknownColumns])));
  notes.push(...lines(say(services.i18n, 'archive.note.absentColumns'), reading.tables.map((table) => [table.name, table.absentColumns])));

  const comments = commentTable ? commentRows(commentTable) : [];
  if (comments.length > 0) notes.push(say(services.i18n, 'archive.note.comments', { count: comments.length }));
  const counts = reading.tables.filter((table) => table.rows.length > 0).map((table) => ({ table: table.name, rows: table.rows.length }));
  const rowCount = counts.reduce((total, item) => total + item.rows, 0);
  const label = doc.projectName.trim().length > 0 ? `${number} - ${doc.projectName.trim()}` : number;
  return ok({
    fileName: source.fileName, label, tables: reading.tables, comments, files: source.files, renumbered, brought, notes, counts, rowCount,
    question: say(services.i18n, 'archive.import.question', { project: label, file: source.fileName, rows: rowCount || rowCountOf(doc), tables: counts.length }),
  });
}

function commentRows(table: ArchiveTable): Record<string, unknown>[] {
  return table.rows.map((cells) => Object.fromEntries(table.columns.map((column, i) => [column.trim(), cells[i]])));
}

const SYSTEM = new Set(['id', '_v', '_deletedBatch', '_deletedOn', '_deletedBy', 'createdOn', 'createdBy', 'updatedOn', 'updatedBy']);

/**
 * R-IMP-88: writes the rows, parents first, in ONE gesture; a row whose id is already used gets
 * a new one and the rows that name it follow; the rows the archive held deleted come back deleted;
 * the files of the documents go back to the library (one already there is kept).
 */
export async function applyImport(services: ArchiveServices, library: Library | undefined, plan: ImportPlan): Promise<Result<{ text: string; rows: number }>> {
  const ids = new Map<string, string>();
  const keyOf = (entity: string, id: string): string => `${entity}\u0000${id}`;
  const refFields = (def: EntityDef) => def.fields.filter((field) => (field.kind === 'ref' || field.kind === 'multiref') && field.ref);
  const done = services.store.tryTx({ label: say(services.i18n, 'archive.gesture.import', { project: plan.label }), command: 'archive.import', asStored: true }, (w) => {
    const pending: { def: EntityDef; id: string; rec: Rec }[] = [];
    // R-DAT-49: the targets the rows cannot come back without, first; a row that waited for one names it.
    const waited = new Map<Rec, Record<string, string>>();
    for (const target of plan.brought) {
      const free = target.id !== '' && !w.table(target.entity).get(target.id);
      const made = w.insert(target.entity, free ? { ...target.values, id: target.id } : target.values);
      for (const row of target.rows) waited.set(row.rec, { ...waited.get(row.rec), [row.field]: made.id });
    }
    const mapped = (def: EntityDef, rec: Rec): { values: Record<string, unknown>; complete: boolean } => {
      const values: Record<string, unknown> = {};
      let complete = true;
      for (const [key, value] of Object.entries(rec)) if (!SYSTEM.has(key)) values[key] = value;
      Object.assign(values, waited.get(rec));
      for (const field of refFields(def)) {
        const value = values[field.key];
        const one = (id: unknown): unknown => {
          if (typeof id !== 'string' || !plan.renumbered.has(keyOf(field.ref!, id))) return id;
          const now = ids.get(keyOf(field.ref!, id));
          if (now === undefined) complete = false;
          return now;
        };
        if (Array.isArray(value)) values[field.key] = value.map(one).filter((id) => id !== undefined);
        else if (value !== undefined) { const id = one(value); if (id === undefined) delete values[field.key]; else values[field.key] = id; }
      }
      return { values, complete };
    };
    for (const table of plan.tables) {
      for (const row of table.rows) {
        const { values, complete } = mapped(table.def, row.rec);
        const renumber = plan.renumbered.has(keyOf(table.def.key, row.id));
        const written = w.insert(table.def.key, renumber ? values : { ...values, id: row.id });
        ids.set(keyOf(table.def.key, row.id), written.id);
        if (!complete) pending.push({ def: table.def, id: written.id, rec: row.rec });
      }
    }
    // Links to rows written after the row that names them.
    for (const item of pending) {
      const { values } = mapped(item.def, item.rec);
      const patch = Object.fromEntries(refFields(item.def).filter((field) => values[field.key] !== undefined).map((field) => [field.key, values[field.key]]));
      w.update(item.def.key, item.id, patch);
    }
    if (w.entityDef(COMMENT_ENTITY)) {
      for (const comment of plan.comments) {
        const record = ids.get(keyOf(String(comment.entity), String(comment.record)));
        if (!record) continue;
        const values = Object.fromEntries(Object.entries(comment).filter(([key, value]) => !SYSTEM.has(key) && value !== null));
        w.insert(COMMENT_ENTITY, { ...values, record });
      }
    }
    for (const table of [...plan.tables].reverse()) {
      const deleted = table.rows.filter((row) => row.deleted).map((row) => ids.get(keyOf(table.def.key, row.id))!).filter((id) => { const rec = w.table(table.def.key).get(id); return rec !== undefined && !isDeleted(rec); });
      if (deleted.length > 0 && table.def.removal === 'soft') w.softDelete(table.def.key, deleted);
    }
  });
  if (!done.ok) {
    return refused({ ...done.refusal, message: `${done.refusal.message}\n\n${say(services.i18n, 'archive.nothing')}\n${say(services.i18n, 'archive.file', { file: plan.fileName })}` });
  }
  const notes = [...plan.notes];
  // R-SCH-60: the items imported that are on a level their type does not have here are named, never converted.
  const written = new Set(ids.values());
  const offLevel = offLevelNotice(services, (item) => written.has(item.id));
  if (offLevel !== '') notes.push(offLevel);
  if (library && plan.files.length > 0) {
    await library.ready();
    let put = 0;
    let kept = 0;
    for (const file of plan.files) {
      if (library.has(file.path)) { kept += 1; continue; }
      const stored = await library.put({ path: file.path, name: file.path.split('\\').pop() ?? file.path, type: '', storedOn: services.clock(), bytes: file.bytes });
      if (stored.ok) put += 1;
    }
    if (put > 0) notes.push(say(services.i18n, 'archive.note.files', { count: put }));
    if (kept > 0) notes.push(say(services.i18n, 'archive.note.filesKept', { count: kept }));
  }
  const report = say(services.i18n, 'archive.import.report', { project: plan.label, file: plan.fileName, rows: plan.rowCount, tables: plan.counts.length });
  return ok({ text: [report, ...notes].join('\n'), rows: plan.rowCount });
}
