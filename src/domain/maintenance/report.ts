// Report lines and file names of the maintenance gestures (Tracker Set_Rules:
// JoinLimited, FileNameOf, SameFileName, ProposedDataFileName,
// WithDataExtension). Pure text rules: the suffixes and the extension come
// from the pack (C-APP-05, C-APP-55), nothing is read from a disk.

/** The items joined, at most `max` of them, then "... and N more" (R-APP-69, C-APP-57). */
export function joinLimited(items: readonly unknown[], max: number, separator = ', ', more = (n: number) => `... and ${n} more`): string {
  let text = '';
  let shown = 0;
  for (const item of items) {
    if (shown >= max) {
      text += separator + more(items.length - shown);
      break;
    }
    if (shown > 0) text += separator;
    text += String(item);
    shown += 1;
  }
  return text;
}

/** The file name of a path or of a web address ("C:\a\b.xlsx" gives "b.xlsx"). */
export function fileNameOf(path: string): string {
  const normalized = path.replaceAll('/', '\\');
  return normalized.slice(normalized.lastIndexOf('\\') + 1);
}

/** Compared by name, case aside (R-APP-50): a synchronised file knows itself by a web address. */
export function sameFileName(first: string, second: string): boolean {
  return fileNameOf(first).toLowerCase() === fileNameOf(second).toLowerCase();
}

export interface FileNaming {
  /** What the name of a workspace file ends with, before its extension ("-Tracker"). */
  suffix: string;
  /** With its dot (".xlsx", ".jalons.json"). */
  extension: string;
  /** The stem of a file nobody named ("New"). */
  blank: string;
  /** What the copy emptied for a demonstration adds to the stem (" - Demo"). */
  copySuffix: string;
}

/**
 * The name proposed for a new workspace file (C-APP-05): the extension and a
 * suffix already there are taken off first, so that it is never doubled.
 */
export function proposedFileName(baseName: string, naming: Pick<FileNaming, 'suffix' | 'extension' | 'blank'>): string {
  let stem = fileNameOf(baseName).trim();
  const dot = stem.lastIndexOf('.');
  if (dot > 0) stem = stem.slice(0, dot);
  if (naming.suffix.length > 0 && stem.toLowerCase().endsWith(naming.suffix.toLowerCase())) stem = stem.slice(0, stem.length - naming.suffix.length);
  stem = stem.trim();
  if (stem.length === 0) stem = naming.blank;
  return stem + naming.suffix + naming.extension;
}

/** The path with the extension, added or put in place of another one. */
export function withExtension(path: string, extension: string): string {
  let text = path.trim();
  const dot = text.lastIndexOf('.');
  const slash = text.replaceAll('/', '\\').lastIndexOf('\\');
  if (dot > slash + 1) text = text.slice(0, dot);
  return text + extension;
}

/** The name proposed for the emptied copy of a workspace (R-APP-50, C-APP-55): "<stem> - Demo<extension>". */
export function copyFileName(currentName: string, naming: Pick<FileNaming, 'extension' | 'copySuffix'>): string {
  let stem = fileNameOf(currentName);
  const known = stem.toLowerCase().endsWith(naming.extension.toLowerCase()) ? stem.length - naming.extension.length : stem.lastIndexOf('.');
  if (known > 0) stem = stem.slice(0, known);
  return stem + naming.copySuffix + naming.extension;
}
