// The files of an estimate, project by project (R-CFG-45, port of Dom_GuideEce and of the list Set_GuideEce.EceRows
// builds): one row per file imported of each living project - its name, how many rows, what they cost, when it
// was last imported -, one row "none" for a project without file. Pure: the rows are read by the caller.
import type { FolderInfo } from './estimate-session';

const KEY_SEPARATOR = '|';

/** The key of the row of a file of a project; the project key alone for the row of a project without file (Dom_GuideEce.RowKey). */
export function fileRowKey(projectKey: string, folderKey: string): string {
  return folderKey.trim() === '' ? projectKey.trim() : `${projectKey.trim()}${KEY_SEPARATOR}${folderKey.trim()}`;
}

/** The project key of a row key (Dom_GuideEce.ProjectOfRow). */
export function projectOfRow(rowKey: string): string {
  const at = rowKey.indexOf(KEY_SEPARATOR);
  return (at < 0 ? rowKey : rowKey.slice(0, at)).trim();
}

/** The folder key of a row key, '' for the row of a project without file (Dom_GuideEce.DossierOfRow). */
export function folderOfRow(rowKey: string): string {
  const at = rowKey.indexOf(KEY_SEPARATOR);
  return at < 0 ? '' : rowKey.slice(at + 1).trim();
}

export interface FileWords { none: string; more: string }

/** How many files a line names before "(+N more)" (Dom_GuideEce.MAX_FILES_NAMED, C-CFG-51). */
export const MAX_FILES_NAMED = 2;

/** The files of a project on one line: "none", the first ones named, then "(+N more)" (Dom_GuideEce.FilesText). */
export function filesText(names: readonly string[], words: FileWords = { none: 'none', more: '(+{count} more)' }): string {
  const kept = names.map((name) => name.trim()).filter((name) => name !== '');
  if (kept.length === 0) return words.none;
  const shown = kept.slice(0, MAX_FILES_NAMED).join(', ');
  return kept.length > MAX_FILES_NAMED ? `${shown} ${words.more.replace('{count}', String(kept.length - MAX_FILES_NAMED))}` : shown;
}

/** A cost as a whole number with thousands, half away from zero (Dom_GuideEce.CostText: Format "#,##0"). */
export function costText(cost: number, group = ','): string {
  const whole = Math.sign(cost) * Math.floor(Math.abs(cost) + 0.5 + 1e-9);
  const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return whole < 0 ? `-${digits}` : digits;
}

export interface FileRow {
  /** fileRowKey(project record, folder key). */
  key: string;
  projectId: string;
  projectNumber: string;
  /** The folder as first written; '' on the row of a project without file. */
  folder: string;
  /** False on the row "none" of a project without file. */
  hasFile: boolean;
  rows: number;
  cost: number;
  /** The latest Imported On of the rows of the file ('' none). */
  imported: string;
}

/**
 * The rows of the list: the projects in the order given, the files of each in table order; a project without
 * file has its row all the same (Set_GuideEce.EceRows).
 */
export function fileRows(
  projects: readonly { id: string; number: string }[], foldersOf: (projectNumber: string) => readonly FolderInfo[], folderKey: (folder: string) => string,
): FileRow[] {
  return projects.flatMap((project): FileRow[] => {
    const folders = foldersOf(project.number);
    if (folders.length === 0) return [{ key: fileRowKey(project.id, ''), projectId: project.id, projectNumber: project.number, folder: '', hasFile: false, rows: 0, cost: 0, imported: '' }];
    return folders.map((info) => ({
      key: fileRowKey(project.id, folderKey(info.folder)), projectId: project.id, projectNumber: project.number, folder: info.folder,
      hasFile: folderKey(info.folder) !== '', rows: info.rows, cost: info.cost, imported: info.imported ?? '',
    }));
  });
}

export interface FileCellWords { none: string; noFileName: string }

/** The cells of a row: Project, file, Rows, Estimated cost, Imported On (as a date); a project without file shows "none" and nothing else. */
export function fileCells(row: FileRow, words: FileCellWords, format: { group: string; date(iso: string): string }): string[] {
  if (row.rows === 0 && !row.hasFile) return [row.projectNumber, words.none, '', '', ''];
  const day = row.imported.slice(0, 10);
  return [row.projectNumber, row.hasFile ? row.folder : words.noFileName, String(row.rows), costText(row.cost, format.group), /^\d{4}-\d\d-\d\d$/.test(day) ? format.date(day) : row.imported];
}
