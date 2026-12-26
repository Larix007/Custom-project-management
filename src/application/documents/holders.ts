// The file of a holder — a document, a quote, any record a pack declares
// (F-IMP-16): where it is filed, attaching, replacing, detaching and
// opening it. The file is stored first, then the path is recorded in ONE
// gesture (R-IMP-61); the application never deletes a file, a replacement by
// a file of the same name is the only overwrite, asked first (R-IMP-63).
import { holderOf, type HolderDef } from '../../domain/documents/options';
import {
  buildFolder, cleanSegment, fileNameOfPath, filingName, folderOfPath, isProgramFile, isUrlPath, joinPath, refusalOrOk, segmentRefusal,
  storageKey, storedPathProblem, storedPathRefusal, type LinkState,
} from '../../domain/documents/paths';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import { recordTitle } from '../../domain/records/policy';
import { clean, isBlank } from '../../domain/util/text';
import type { PickedBytes, StoredFile } from '../ports/attachments';
import { documentOptions, nounOf, refusalOf, say, type DocumentServices } from './context';
import type { Library } from './library';
import { quoteLabel } from './quotes';

export interface HolderTarget {
  entity: string;
  id: string;
}

/** R-IMP-62: what the link of a path says, read from the library without waiting. */
export function linkStateOf(path: unknown, library: Pick<Library, 'state' | 'has'>): LinkState {
  const text = clean(path);
  if (text.length === 0) return 'none';
  if (isUrlPath(text)) return 'link';
  if (storedPathProblem(text) === 'drive' || text.startsWith('\\\\')) return 'external';
  const state = library.state();
  if (state === 'unavailable') return 'rootUnset';
  if (state !== 'ready') return 'rootUnavailable';
  return library.has(text) ? 'present' : 'fileMissing';
}

export interface HolderView {
  holder: HolderDef;
  rec: Rec;
  /** The word of the messages: "document", "quote". */
  noun: string;
  path: string;
  state: LinkState;
  fileName: string;
}

export function holderView(services: DocumentServices, library: Pick<Library, 'state' | 'has'>, target: HolderTarget): HolderView | undefined {
  const holder = holderOf(documentOptions(services), target.entity);
  const rec = holder ? services.store.table(target.entity).get(target.id) : undefined;
  if (!holder || !rec || services.store.isHidden(target.entity, target.id)) return undefined;
  const path = clean(rec[holder.pathField]);
  return { holder, rec, noun: nounOf(services.i18n, holder.noun), path, state: linkStateOf(path, library), fileName: isUrlPath(path) ? path : fileNameOfPath(path) };
}

/** The parent a holder names, and the number of its container (R-IMP-61: a holder of a PN Level is filed under its project). */
export function containerNumber(reader: Reader, holder: HolderDef, rec: Rec): string {
  for (const parent of holder.parents) {
    const id = clean(rec[parent.field]);
    if (id.length === 0) continue;
    let entity = parent.entity;
    let current: Rec | undefined = reader.table(entity).get(id);
    for (let i = 0; current && i < parent.container.length - 1; i += 1) {
      const step = parent.container[i]!;
      const field = reader.entityDef(entity)?.fields.find((item) => item.key === step);
      if (!field?.ref) return '';
      entity = field.ref;
      current = reader.table(entity).get(clean(current[step]));
    }
    return current ? clean(current[parent.container[parent.container.length - 1]!]) : '';
  }
  return '';
}

/** R-IMP-61: `<container number>\<folder code>`, or why the application cannot tell (Doc_Holders.ResolveFolder). */
export function filingFolder(services: DocumentServices, holder: HolderDef, rec: Rec): Result<string> {
  const container = containerNumber(services.store, holder, rec);
  const code = 'code' in holder.folder ? holder.folder.code : clean(rec[holder.folder.field]);
  const folder = buildFolder(container, code);
  if (folder.length > 0) return ok(folder);
  return refused(refusalOf(services.i18n, { code: 'DOC_NO_FOLDER', params: { container: refusalOrOk(container), folder: refusalOrOk(code) } }));
}

/** True when another holder — of any kind — already names this path (Doc_Holders.FilingName). */
function claimedElsewhere(services: DocumentServices, key: string, self: HolderTarget): boolean {
  for (const holder of documentOptions(services)?.holders ?? []) {
    for (const rec of services.store.table(holder.entity).all()) {
      if (holder.entity === self.entity && rec.id === self.id) continue;
      const path = clean(rec[holder.pathField]);
      if (path.length > 0 && !isUrlPath(path) && storageKey(path) === key) return true;
    }
  }
  return false;
}

interface Found {
  holder: HolderDef;
  rec: Rec;
  noun: string;
  path: string;
}

function find(services: DocumentServices, target: HolderTarget): Result<Found> {
  const holder = holderOf(documentOptions(services), target.entity);
  const noun = nounOf(services.i18n, holder?.noun ?? 'document');
  const rec = holder ? services.store.table(target.entity).get(target.id) : undefined;
  if (!holder || !rec || services.store.isHidden(target.entity, target.id)) return refused(refusalOf(services.i18n, { code: 'DOC_HOLDER_GONE', params: { noun } }));
  return ok({ holder, rec, noun, path: clean(rec[holder.pathField]) });
}

export type ReplaceKind = 'same' | 'other';

/** R-IMP-63: what replacing by this file means — the same name overwrites, another name is filed beside. */
export function replaceQuestion(services: DocumentServices, target: HolderTarget, fileName: string): Result<{ kind: ReplaceKind; text: string }> {
  const found = find(services, target);
  if (!found.ok) return found;
  const { path, noun } = found.value;
  if (path.length === 0 || isUrlPath(path)) return refused(refusalOf(services.i18n, { code: 'DOC_NOTHING_TO_REPLACE', params: { noun } }));
  const kind: ReplaceKind = fileNameOfPath(path).toLowerCase() === cleanSegment(fileName).toLowerCase() ? 'same' : 'other';
  return ok({ kind, text: say(services.i18n, `documents.replace.${kind}`, { path, noun }) });
}

export interface Filed {
  path: string;
  /** The file of the same name was overwritten: the one gesture that cannot be undone. */
  overwritten: boolean;
}

/**
 * F-IMP-16, R-IMP-61: files a document for a holder that has none (`attach`), or in place of the
 * one it has (`replace`: the caller asked `replaceQuestion` first). The content is stored, then
 * the path recorded in one gesture; a refusal stores nothing.
 */
export async function attachFile(
  services: DocumentServices, library: Library, target: HolderTarget, file: PickedBytes | null, mode: 'attach' | 'replace' = 'attach',
): Promise<Result<Filed>> {
  const { i18n, store } = services;
  const found = find(services, target);
  if (!found.ok) return found;
  const { holder, rec, noun, path } = found.value;
  const fail = (code: string, params: Record<string, unknown> = {}): Result<Filed> => refused(refusalOf(i18n, { code, params }, { entity: target.entity, id: target.id }));
  if (mode === 'attach' && path.length > 0) return fail('DOC_ALREADY_FILED', { noun, path });
  if (mode === 'replace' && (path.length === 0 || isUrlPath(path))) return fail('DOC_NOTHING_TO_REPLACE', { noun });
  if (!file) return fail('DOC_NO_FILE');
  const options = documentOptions(services)!;
  const name = cleanSegment(fileNameOfPath(file.name));
  const nameRefusal = segmentRefusal(name);
  if (nameRefusal) return fail('DOC_NAME_REFUSED', { refusal: nameRefusal });
  if (isProgramFile(name, options.blockedExtensions)) return fail('DOC_PROGRAM_REFUSED', { path: name });
  const megabytes = file.bytes.length / (1024 * 1024);
  if (megabytes > options.maxFileMb) return fail('DOC_TOO_LARGE', { size: Math.ceil(megabytes * 10) / 10, max: options.maxFileMb });
  const folder = filingFolder(services, holder, rec);
  if (!folder.ok) return folder;
  if ((await library.ready()) === 'unavailable') return fail('DOC_NO_STORAGE');
  const stamp = services.clock();
  const sameName = mode === 'replace' && fileNameOfPath(path).toLowerCase() === name.toLowerCase() && folderOfPath(path).toLowerCase() === folder.value.toLowerCase();
  const filedName = sameName ? fileNameOfPath(path) : filingName(name, folder.value, (key) => library.has(key) || claimedElsewhere(services, key, target), stamp);
  const filedPath = joinPath(folder.value, filedName);
  const stored: StoredFile = { path: filedPath, name: filedName, type: file.type, storedOn: stamp, bytes: file.bytes };
  const put = await library.put(stored);
  if (!put.ok) return refused(refusalOf(i18n, { code: put.refusal.code, params: put.refusal.params }));
  if (filedPath !== path) {
    const written = store.tryTx({ label: say(i18n, `documents.gesture.${mode}`), command: `documents.${mode}` }, (w) => w.update(target.entity, target.id, { [holder.pathField]: filedPath }));
    if (!written.ok) return written;
  }
  return ok({ path: filedPath, overwritten: sameName });
}

/** A link to a page kept as the reference of a holder that has no file. */
export function attachLink(services: DocumentServices, target: HolderTarget, url: string): Result<Filed> {
  const found = find(services, target);
  if (!found.ok) return found;
  const { holder, noun, path } = found.value;
  if (path.length > 0) return refused(refusalOf(services.i18n, { code: 'DOC_ALREADY_FILED', params: { noun, path } }));
  const address = url.trim();
  if (!isUrlPath(address)) return refused(refusalOf(services.i18n, { code: 'DOC_LINK_REFUSED', params: { url: address } }));
  const written = services.store.tryTx({ label: say(services.i18n, 'documents.gesture.link'), command: 'documents.link' }, (w) => w.update(target.entity, target.id, { [holder.pathField]: address }));
  return written.ok ? ok({ path: address, overwritten: false }) : written;
}

/** F-IMP-16, R-IMP-63: clears the link; the file stays in the library. */
export function detachFile(services: DocumentServices, target: HolderTarget): Result<string> {
  const found = find(services, target);
  if (!found.ok) return found;
  const { holder, noun, path } = found.value;
  if (path.length === 0) return refused(refusalOf(services.i18n, { code: 'DOC_NOTHING_ATTACHED', params: { noun } }));
  const written = services.store.tryTx({ label: say(services.i18n, 'documents.gesture.detach'), command: 'documents.detach' }, (w) => w.update(target.entity, target.id, { [holder.pathField]: null }));
  return written.ok ? ok(path) : written;
}

export type Opened = { kind: 'file'; file: StoredFile } | { kind: 'link'; url: string };

/** F-IMP-16, R-IMP-62: what opening the document of a holder shows, or why it cannot (Doc_Holders.OpenDocument). */
export async function openFile(services: DocumentServices, library: Library, target: HolderTarget): Promise<Result<Opened>> {
  const found = find(services, target);
  if (!found.ok) return found;
  const { noun, path } = found.value;
  const fail = (code: string, params: Record<string, unknown> = {}): Result<Opened> => refused(refusalOf(services.i18n, { code, params }));
  if (isBlank(path)) return fail('DOC_NOT_FILED', { noun });
  if (isUrlPath(path)) return ok({ kind: 'link', url: path });
  await library.ready();
  const state = linkStateOf(path, library);
  if (state === 'external') return fail('DOC_EXTERNAL_PATH', { path });
  const refusal = storedPathRefusal(path);
  if (refusal) return fail('DOC_PATH_REFUSED', { refusal, path });
  if (isProgramFile(path, documentOptions(services)?.blockedExtensions)) return fail('DOC_PROGRAM_REFUSED', { path });
  if (state === 'rootUnset' || state === 'rootUnavailable') return fail('DOC_NO_STORAGE');
  const file = state === 'present' ? await library.get(path) : null;
  return file ? ok({ kind: 'file', file }) : fail('DOC_GONE', { path });
}

/** The paths the holders of the workspace name, as keys of the library (the files nothing points at are the others). */
export function claimedKeys(services: DocumentServices): Set<string> {
  const keys = new Set<string>();
  for (const holder of documentOptions(services)?.holders ?? []) {
    for (const rec of services.store.table(holder.entity).all()) {
      const path = clean(rec[holder.pathField]);
      if (path.length > 0 && !isUrlPath(path)) keys.add(storageKey(path));
    }
  }
  return keys;
}

/** How a record that holds a file is named in a message (Doc_References.ReferenceLabel, Doc_Quotes.QuoteLabel): "<type> <number>", the label of a quote. */
export function holderLabel(services: DocumentServices, entity: string, rec: Rec): string {
  const holder = holderOf(documentOptions(services), entity);
  if (holder?.quote) return quoteLabel(services, entity, rec);
  const rules = holder?.reference;
  if (!rules) return '';
  const typeField = services.store.entityDef(entity)?.fields.find((field) => field.key === rules.typeField);
  const typeDef = typeField?.ref ? services.store.entityDef(typeField.ref) : undefined;
  const type = typeDef ? services.store.table(typeDef.key).get(clean(rec[rules.typeField])) : undefined;
  return `${typeDef && type ? recordTitle(typeDef, type, services.store) : clean(rec[rules.typeField])} ${clean(rec[rules.numberField])}`.trim();
}

/** Files named by a deletion question; the others are counted. */
const MAX_KEPT_NAMED = 10;

/**
 * F-IMP-15 (Doc_References.DeleteReference, Doc_Quotes.DeleteQuote): deleting a record never deletes its file; the question
 * says where it stays. "" when none of these records has one (the address of a page is not in the library).
 */
export function keptFilesWarning(services: DocumentServices, entity: string, ids: readonly string[]): string {
  const holder = holderOf(documentOptions(services), entity);
  if (!holder) return '';
  const paths = ids.map((id) => clean(services.store.table(entity).get(id)?.[holder.pathField])).filter((path) => path !== '' && !isUrlPath(path));
  if (paths.length === 0) return '';
  if (paths.length === 1) return say(services.i18n, 'documents.delete.keepsOne', { path: paths[0] });
  const named = paths.slice(0, MAX_KEPT_NAMED).map((path) => `- ${path}`);
  if (paths.length > MAX_KEPT_NAMED) named.push(say(services.i18n, 'documents.delete.more', { count: paths.length - MAX_KEPT_NAMED }));
  return say(services.i18n, 'documents.delete.keepsMany', { count: paths.length, paths: named.join('\n') });
}
