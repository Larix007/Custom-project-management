// Archive Projects (F-IMP-21): the closed or deleted projects that can leave
// the workspace, the file of each, and their real removal with everything
// that depends on them — one gesture, undone like any other.
import {
  FORMAT_VERSION, MAX_ARCHIVE_BYTES, choiceLabel, documentIssue, documentText, freeFileName, fileStem, isArchivableStatus, rowCountOf,
  type ArchiveDocument,
} from '../../domain/archive/format';
import { tableNameOf } from '../../domain/archive/options';
import { leavesFirst, projectRows, type ProjectRows } from '../../domain/archive/perimeter';
import { columnsOf, encodeRow } from '../../domain/archive/tables';
import { isDeleted } from '../../domain/data/deleted';
import { DOCUMENTS_FEATURE, readDocumentOptions } from '../../domain/documents/options';
import { isUrlPath, storedPathProblem } from '../../domain/documents/paths';
import { COMMENT_ENTITY } from '../../domain/model/kernel';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import { today } from '../../domain/util/dates';
import { clean, isBlank } from '../../domain/util/text';
import type { BundleCodec, BundleEntry } from '../ports/attachments';
import type { Library } from '../documents/library';
import { archiveContext, refusalOf, say, wordsOf, worldOf, type ArchiveContext, type ArchiveServices } from './context';

export const ARCHIVE_MEMBER = 'archive.json';
export const FILES_FOLDER = 'files/';

export interface Candidate {
  id: string;
  number: string;
  label: string;
  deleted: boolean;
  /** Every row that would leave with the project, deleted rows included. */
  rows: number;
}

const refuse = (services: ArchiveServices, code: string, params: Record<string, unknown> = {}): Result<never> =>
  refused({ code, message: say(services.i18n, `refusal.${code}`, params), params });

function isClosed(services: ArchiveServices, context: ArchiveContext, project: Rec): boolean {
  const { statusField, statuses, statusRole } = context.options;
  if (!statusField) return false;
  const status = project[statusField];
  if (isArchivableStatus(status, statuses)) return true;
  const list = context.project.fields.find((field) => field.key === statusField)?.list;
  return statusRole !== undefined && list !== undefined && !isBlank(status) && services.lists.hasRole(list, status, statusRole);
}

function rowsOf(services: ArchiveServices, context: ArchiveContext, projectId: string): ProjectRows[] {
  return projectRows(services.store, context.order, context.projectEntity, projectId);
}

function commentsOf(services: ArchiveServices, rows: readonly ProjectRows[]): Rec[] {
  if (!services.store.entityDef(COMMENT_ENTITY)) return [];
  const mine = new Set(rows.flatMap((table) => table.rows.map((rec) => `${table.def.key}\u0000${rec.id}`)));
  return services.store.table(COMMENT_ENTITY).all({ includeDeleted: true }).filter((rec) => mine.has(`${String(rec.entity)}\u0000${String(rec.record)}`));
}

/** R-IMP-81: the projects that can be archived — closed or deleted, with a number — and their label. */
export function archiveCandidates(services: ArchiveServices): Candidate[] {
  const context = archiveContext(services);
  if (!context) return [];
  const { numberField, nameField, statusField } = context.options;
  const result: Candidate[] = [];
  for (const project of services.store.table(context.projectEntity).all({ includeDeleted: true })) {
    const deleted = isDeleted(project);
    if (isBlank(project[numberField]) || (!deleted && !isClosed(services, context, project))) continue;
    const phrase = deleted
      ? say(services.i18n, 'archive.deleted', { day: String(project._deletedOn ?? '').slice(0, 10), by: clean(project._deletedBy) })
      : '';
    result.push({
      id: project.id, number: clean(project[numberField]), deleted,
      label: choiceLabel(project[numberField], nameField ? project[nameField] : '', statusField ? project[statusField] : '', phrase),
      rows: rowsOf(services, context, project.id).reduce((sum, table) => sum + table.rows.length, 0),
    });
  }
  return result.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
}

/** C-IMP-51: a filter box is offered beyond this many candidates. */
export const filterBeyond = (services: ArchiveServices): number => archiveContext(services)?.options.filterBeyond ?? 15;

/** F-IMP-21, R-IMP-85: what is asked before the projects leave. */
export function archiveQuestion(services: ArchiveServices, candidates: readonly Candidate[]): string {
  return say(services.i18n, 'archive.question', { projects: candidates.length, rows: candidates.reduce((sum, item) => sum + item.rows, 0) });
}

export interface BuiltArchive {
  doc: ArchiveDocument;
  text: string;
  rows: ProjectRows[];
  comments: Rec[];
  /** The filed paths of the documents of the project. */
  paths: string[];
}

/** R-IMP-82, R-IMP-84: the archive of one project: its row, then every table of the perimeter, parents first. */
export function buildArchive(services: ArchiveServices, projectId: string, source = ''): BuiltArchive | null {
  const context = archiveContext(services);
  const project = context ? services.store.table(context.projectEntity).get(projectId) : undefined;
  if (!context || !project) return null;
  const world = worldOf(services, context, services.store);
  const rows = rowsOf(services, context, projectId);
  const tables = rows.map(({ def, rows: recs }) => {
    const columns = columnsOf(def);
    return { name: tableNameOf(def), columns: columns.map((column) => column.name), rows: recs.map((rec) => encodeRow(world, def, columns, rec)) };
  });
  const comments = commentsOf(services, rows);
  const commentDef = services.store.entityDef(COMMENT_ENTITY);
  if (commentDef && comments.length > 0) {
    const columns = columnsOf(commentDef);
    tables.push({ name: COMMENT_ENTITY, columns: columns.map((column) => column.name), rows: comments.map((rec) => encodeRow(world, commentDef, columns, rec)) });
  }
  const holders = readDocumentOptions(services.config.feature<unknown>(DOCUMENTS_FEATURE))?.holders ?? [];
  const paths = new Set<string>();
  for (const table of rows) {
    const holder = holders.find((item) => item.entity === table.def.key);
    if (!holder) continue;
    for (const rec of table.rows) {
      const path = clean(rec[holder.pathField]);
      if (path.length > 0 && !isUrlPath(path) && storedPathProblem(path) === null) paths.add(path);
    }
  }
  const { numberField, nameField, schemaVersion, appVersion, shape } = context.options;
  const doc: ArchiveDocument = {
    format: shape.format, formatVersion: FORMAT_VERSION, schemaVersion,
    projectNumber: clean(project[numberField]), projectId: project.id, projectName: nameField ? clean(project[nameField]) : '',
    archivedOn: services.clock().replace(/Z$/, '').replace(/\.\d+$/, ''), archivedBy: services.user(),
    sourceWorkbook: source, addinVersion: appVersion, tables,
  };
  return { doc, text: documentText(doc), rows, comments, paths: [...paths] };
}

export interface ArchiveFile {
  name: string;
  type: string;
  bytes: Uint8Array;
  number: string;
  rows: number;
}

export interface ArchiveGateway {
  library?: Library;
  bundles?: BundleCodec;
}

export interface ArchiveOutcome {
  files: ArchiveFile[];
  rows: number;
  text: string;
}

/**
 * R-IMP-83, R-IMP-85: writes one file per project, reads each back and checks it, and only then
 * removes the projects with everything of their perimeter — in ONE gesture. Nothing leaves the
 * workspace when one file fails its check. The files of the documents stay in the library; a
 * project that has some gets them beside its archive, in one bundle.
 */
export async function archiveProjects(
  services: ArchiveServices, gateway: ArchiveGateway, projectIds: readonly string[], source = '',
): Promise<Result<ArchiveOutcome>> {
  const context = archiveContext(services);
  if (!context || projectIds.length === 0) return refuse(services, 'ARCHIVE_NONE_CHOSEN');
  const candidates = new Map(archiveCandidates(services).map((item) => [item.id, item]));
  const built: BuiltArchive[] = [];
  const files: ArchiveFile[] = [];
  const names = new Set<string>();
  const day = today(services.clock);
  for (const id of projectIds) {
    const project = services.store.table(context.projectEntity).get(id);
    const number = clean(project?.[context.options.numberField]);
    if (!project || number.length === 0) return refuse(services, 'ARCHIVE_NO_NUMBER');
    if (!candidates.has(id)) return refuse(services, 'ARCHIVE_NOT_ARCHIVABLE', { number });
    const archive = buildArchive(services, id, source);
    if (!archive) return refuse(services, 'ARCHIVE_NO_NUMBER');
    // Read back and checked before anything leaves.
    let parsed: unknown;
    try { parsed = JSON.parse(archive.text); } catch (error) { return refuse(services, 'ARCHIVE_CHECK_FAILED', { number, reason: String(error) }); }
    const issue = documentIssue(parsed, context.options.shape);
    if (issue) return refuse(services, 'ARCHIVE_CHECK_FAILED', { number, reason: refusalOf(services, context, issue).message });
    const expected = archive.rows.reduce((sum, table) => sum + table.rows.length, 0) + archive.comments.length;
    if (rowCountOf(parsed as ArchiveDocument) !== expected) return refuse(services, 'ARCHIVE_CHECK_FAILED', { number, reason: `${rowCountOf(parsed as ArchiveDocument)} / ${expected}` });
    let bytes: Uint8Array = new TextEncoder().encode(archive.text);
    let extension = '.json';
    let type = 'application/json';
    const entries: BundleEntry[] = [];
    if (gateway.library && gateway.bundles && archive.paths.length > 0) {
      await gateway.library.ready();
      for (const path of archive.paths) {
        const file = await gateway.library.get(path);
        if (file) entries.push({ path: FILES_FOLDER + file.path.split('\\').join('/'), bytes: file.bytes });
      }
    }
    if (entries.length > 0 && gateway.bundles) {
      const text = documentText({ ...archive.doc, files: entries.map((entry) => entry.path.slice(FILES_FOLDER.length)) });
      bytes = gateway.bundles.pack([{ path: ARCHIVE_MEMBER, bytes: new TextEncoder().encode(text) }, ...entries]);
      extension = '.zip';
      type = 'application/zip';
    }
    if (bytes.length > MAX_ARCHIVE_BYTES) return refuse(services, 'ARCHIVE_TOO_LARGE', { number, max: Math.round(MAX_ARCHIVE_BYTES / 1_000_000) });
    const name = freeFileName(fileStem(number, id), day, (candidate) => names.has(candidate.toLowerCase()), extension);
    if (!name) return refuse(services, 'ARCHIVE_CHECK_FAILED', { number, reason: 'no free file name' });
    names.add(name.toLowerCase());
    built.push(archive);
    files.push({ name, type, bytes, number, rows: expected });
  }
  const label = say(services.i18n, 'archive.gesture.archive', { projects: files.length });
  const done = services.store.tryTx({ label, command: 'archive.archive' }, (w) => {
    for (const archive of built) {
      for (const comment of archive.comments) if (w.table(COMMENT_ENTITY).get(comment.id)) w.remove(COMMENT_ENTITY, comment.id, { purge: true });
      for (const table of [...archive.rows].reverse()) {
        for (const rec of leavesFirst(table.def, table.rows)) if (w.table(table.def.key).get(rec.id)) w.remove(table.def.key, rec.id, { purge: true });
      }
    }
  });
  if (!done.ok) return done;
  const rows = files.reduce((sum, file) => sum + file.rows, 0);
  return ok({ files, rows, text: say(services.i18n, 'archive.done', { projects: files.length, rows, files: files.map((file) => file.name).join(', '), ...wordsOf(context) }) });
}
