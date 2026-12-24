// Where a document is filed and what its link says (F-IMP-16, R-IMP-61,
// R-IMP-62): the folder `<container number>\<folder code>`, the names a
// library refuses, the name given when one is taken, the state of a link.
// Port of the Tracker's Doc_Rules and of the pure part of Doc_Files: no disk,
// no storage. A problem is a code and its parameters; the pack words it.
import { clean } from '../util/text';

export const PATH_SEPARATOR = '\\';

/** R-IMP-61: what no name of a folder or of a file may hold. */
export const FORBIDDEN_CHARACTERS = '\\/:*?"<>|';

const RESERVED_DEVICE_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
]);

/** R-IMP-61: the 33 extensions of a program, never filed nor opened (Doc_Files.BLOCKED_EXTENSIONS). */
export const BLOCKED_EXTENSIONS: readonly string[] = [
  'exe', 'bat', 'cmd', 'com', 'scr', 'pif', 'msi', 'msp', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'wsc',
  'sct', 'hta', 'lnk', 'url', 'scf', 'reg', 'cpl', 'msc', 'inf', 'chm', 'xll', 'jar', 'gadget', 'application',
  'appref-ms', 'settingcontent-ms',
];

/** A segment of a path as it is filed: trimmed, the trailing dots and spaces dropped. */
export function cleanSegment(v: unknown): string {
  return clean(v).replace(/[. ]+$/, '').trim();
}

export type SegmentProblem =
  | { code: 'empty' }
  | { code: 'character'; name: string; character: string }
  | { code: 'reserved'; name: string };

/** Why a text cannot name a folder (R-IMP-61); null when it can. */
export function segmentProblem(v: unknown): SegmentProblem | null {
  const name = cleanSegment(v);
  if (name.length === 0) return { code: 'empty' };
  for (const character of FORBIDDEN_CHARACTERS) if (name.includes(character)) return { code: 'character', name, character };
  const dot = name.indexOf('.');
  const stem = (dot >= 0 ? name.slice(0, dot) : name).trim().toUpperCase();
  return RESERVED_DEVICE_NAMES.has(stem) ? { code: 'reserved', name } : null;
}

/** The refusal as the Tracker words it (Doc_Rules.SegmentRefusal); "" when the segment is usable. */
export function segmentRefusal(v: unknown): string {
  const problem = segmentProblem(v);
  if (!problem) return '';
  if (problem.code === 'empty') return 'it is empty';
  if (problem.code === 'character') return `'${problem.name}' contains ${problem.character}, which Windows refuses in a folder name`;
  return `'${problem.name}' is a name Windows reserves for a device`;
}

export function refusalOrOk(v: unknown): string {
  return segmentRefusal(v) || 'usable';
}

const normalizeSeparators = (raw: string): string => raw.trim().replace(/\//g, PATH_SEPARATOR);
const trimTrailing = (raw: string): string => raw.replace(/\\+$/, '');

/** A path without separator at either end, slashes read as backslashes. */
export function trimSeparators(raw: string): string {
  return trimTrailing(normalizeSeparators(raw).replace(/^\\+/, ''));
}

/** Two parts joined by exactly one separator; the left one keeps what makes it absolute. */
export function joinPath(left: string, right: string): string {
  const head = trimTrailing(normalizeSeparators(left));
  const tail = trimSeparators(right);
  if (head.length === 0) return tail;
  return tail.length === 0 ? head : head + PATH_SEPARATOR + tail;
}

/** R-IMP-61: `<container number>\<folder code>`; "" when either cannot name a folder. */
export function buildFolder(container: unknown, folderCode: unknown): string {
  if (segmentProblem(container) || segmentProblem(folderCode)) return '';
  return joinPath(cleanSegment(container), cleanSegment(folderCode));
}

export function fileNameOfPath(path: string): string {
  const trimmed = trimSeparators(path);
  return trimmed.slice(trimmed.lastIndexOf(PATH_SEPARATOR) + 1);
}

export function folderOfPath(path: string): string {
  const trimmed = trimSeparators(path);
  const at = trimmed.lastIndexOf(PATH_SEPARATOR);
  return at < 0 ? '' : trimmed.slice(0, at);
}

/** "20260916-143512" from an ISO timestamp (Doc_Rules.StampText). */
export function stampText(timestamp: string): string {
  const digits = timestamp.replace(/\D/g, '').padEnd(14, '0');
  return `${digits.slice(0, 8)}-${digits.slice(8, 14)}`;
}

/** R-IMP-61: the name given when the place is taken, `name_yyyymmdd-hhnnss.ext` (the last dot only, a leading dot kept). */
export function suffixName(name: string, timestamp: string): string {
  if (name.length === 0) return '';
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  return `${stem}_${stampText(timestamp)}${extension}`;
}

export type StoredPathProblem = 'drive' | 'outside';

/** R-IMP-60: why a stored path is not one of the library — it names a drive or leaves it (Doc_Files.StoredPathRefusal); null for a filed path. */
export function storedPathProblem(path: string): StoredPathProblem | null {
  if (path.includes(':')) return 'drive';
  for (const segment of trimSeparators(path).split(PATH_SEPARATOR)) {
    const name = segment.trim();
    if (name === '.' || name === '..') return 'outside';
  }
  return null;
}

/** The refusal as the Tracker words it; "" for a filed path. */
export function storedPathRefusal(path: string): string {
  const problem = storedPathProblem(path);
  return problem === 'drive' ? 'it names a drive' : problem === 'outside' ? 'it leaves the documentary root' : '';
}

/** The extension of the file a path names, lower case; "" when its name has none. */
export function extensionOfPath(path: string): string {
  const name = normalizeSeparators(path).replace(/[. ]+$/, '');
  const dot = name.lastIndexOf('.');
  return dot > name.lastIndexOf(PATH_SEPARATOR) && dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** R-IMP-61: a program is never filed nor opened, whatever the case of its extension. */
export function isProgramFile(path: string, blocked: readonly string[] = BLOCKED_EXTENSIONS): boolean {
  const extension = extensionOfPath(path);
  return extension.length > 0 && blocked.some((item) => item.trim().toLowerCase().replace(/^\./, '') === extension);
}

/** A link to a page rather than a filed document. */
export function isUrlPath(path: string): boolean {
  return /^https?:\/\//i.test(path.trim());
}

/** %XX sequences read as UTF-8; a lone percent is kept (Doc_Rules.UrlDecode). */
export function urlDecode(text: string): string {
  return text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
    const bytes = run.split('%').filter((pair) => pair.length > 0).map((pair) => parseInt(pair, 16));
    let out = '';
    for (let i = 0; i < bytes.length;) {
      const first = bytes[i]!;
      const size = first >= 0xf0 ? 4 : first >= 0xe0 ? 3 : first >= 0xc0 ? 2 : 1;
      const tail = bytes.slice(i + 1, i + size);
      if (size === 1 || tail.length < size - 1 || tail.some((byte) => (byte & 0xc0) !== 0x80)) {
        out += String.fromCharCode(first);
        i += 1;
        continue;
      }
      let point = first & (size === 2 ? 0x1f : size === 3 ? 0x0f : 0x07);
      for (const byte of tail) point = (point << 6) | (byte & 0x3f);
      out += String.fromCodePoint(point);
      i += size;
    }
    return out;
  });
}

/**
 * R-IMP-62: what the link of a holder says. `link`: the address of a page; `external`: a path
 * outside the library, kept as a reference the application cannot open.
 */
export type LinkState = 'none' | 'rootUnset' | 'rootUnavailable' | 'present' | 'fileMissing' | 'link' | 'external';

/** The order of the Tracker: nothing attached, no library, library unreachable, then the file itself. */
export function linkStateOf(hasDocument: boolean, rootConfigured: boolean, rootAvailable: boolean, fileFound: boolean): LinkState {
  if (!hasDocument) return 'none';
  if (!rootConfigured) return 'rootUnset';
  if (!rootAvailable) return 'rootUnavailable';
  return fileFound ? 'present' : 'fileMissing';
}

/** The mark of the "Doc" column as the Tracker writes it (Doc_Rules.LinkMark). */
export function linkMark(state: LinkState): string {
  switch (state) {
    case 'present': return 'Yes';
    case 'fileMissing': return 'Gone';
    case 'rootUnavailable': return 'Offline';
    case 'rootUnset': return 'No root';
    case 'link': return 'Link';
    case 'external': return 'Path';
    default: return '';
  }
}

/** The key a stored file is found by: its filed path, case and separators aside. */
export function storageKey(path: string): string {
  return trimSeparators(path).toLowerCase();
}

/**
 * R-IMP-61: the name a new file is filed under: its own, unless the place is taken by a file of
 * the library or claimed by another holder — then the stamped name (Doc_Holders.FilingName).
 */
export function filingName(name: string, folder: string, taken: (key: string) => boolean, timestamp: string): string {
  const wanted = cleanSegment(name);
  return taken(storageKey(joinPath(folder, wanted))) ? suffixName(wanted, timestamp) : wanted;
}
