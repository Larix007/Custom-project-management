// The workspace file with the files of its documents: when the library of the
// device holds files the records point at, the export is one bundle (a zip)
// that carries the workspace text beside them; reading it gives both back, and
// the files return to the library of the device that imports it. A workspace
// without file keeps its plain text export.
import { ok, refused, type Result } from '../../domain/model/records';
import type { BundleCodec, BundleEntry } from '../ports/attachments';
import type { Clock } from '../ports/system';
import { claimedKeys } from './holders';
import type { DocumentServices } from './context';
import type { Library } from './library';
import { storageKey } from '../../domain/documents/paths';

export const WORKSPACE_MEMBER = 'workspace.json';
export const FILES_FOLDER = 'files/';

const inBundle = (path: string): string => FILES_FOLDER + path.split('\\').join('/');
const fromBundle = (path: string): string => path.slice(FILES_FOLDER.length).split('/').join('\\');

/** The bundle of a workspace text and of the files its records point at; null when it points at none that is kept here. */
export async function packWorkspace(services: DocumentServices, library: Library | undefined, bundles: BundleCodec | undefined, text: string): Promise<{ bytes: Uint8Array; files: number } | null> {
  if (!library || !bundles) return null;
  if ((await library.ready()) !== 'ready') return null;
  const claimed = claimedKeys(services);
  const entries: BundleEntry[] = [];
  for (const info of library.list()) {
    if (!claimed.has(storageKey(info.path))) continue;
    const file = await library.get(info.path);
    if (file) entries.push({ path: inBundle(file.path), bytes: file.bytes });
  }
  if (entries.length === 0) return null;
  return { bytes: bundles.pack([{ path: WORKSPACE_MEMBER, bytes: new TextEncoder().encode(text) }, ...entries]), files: entries.length };
}

export interface WorkspaceFile {
  text: string;
  files: BundleEntry[];
}

/** The text of a picked workspace file — plain, or carried by a bundle beside the files of the documents. */
export function readWorkspaceBytes(bundles: BundleCodec | undefined, bytes: Uint8Array): Result<WorkspaceFile> {
  if (!bundles || !bundles.recognises(bytes)) return ok({ text: new TextDecoder().decode(bytes), files: [] });
  const entries = bundles.unpack(bytes);
  if (!entries.ok) return entries;
  const member = entries.value.find((entry) => entry.path === WORKSPACE_MEMBER);
  if (!member) return refused({ code: 'DOC_BUNDLE_NO_WORKSPACE', message: 'The bundle holds no workspace.', params: { member: WORKSPACE_MEMBER } });
  return ok({
    text: new TextDecoder().decode(member.bytes),
    files: entries.value.filter((entry) => entry.path.startsWith(FILES_FOLDER)).map((entry) => ({ path: fromBundle(entry.path), bytes: entry.bytes })),
  });
}

/** Puts the files of a bundle back in the library; one already there under the same path is replaced by the file of the bundle. */
export async function restoreFiles(library: Library | undefined, files: readonly BundleEntry[], clock: Clock): Promise<number> {
  if (!library || files.length === 0) return 0;
  if ((await library.ready()) !== 'ready') return 0;
  let put = 0;
  for (const file of files) {
    const stored = await library.put({ path: file.path, name: file.path.split('\\').pop() ?? file.path, type: '', storedOn: clock(), bytes: file.bytes });
    if (stored.ok) put += 1;
  }
  return put;
}
