// The readers of the sources that are texts: CSV, TSV, a pasted table, JSON.
// A workbook is read by the adapter the composition root plugs in under
// "xlsx" (F-IMP-01, C-IMP-56).
import { readDelimited, readJson, type ImportFormat, type SourceSheet } from '../../domain/imports';
import { ok, refused, type Result } from '../../domain/model/records';
import type { ImportReader, ImportSource, Plugins, SourceTable } from '../plugins/plugins';

const tables = (sheets: readonly SourceSheet[]): SourceTable[] => sheets.map((sheet) => ({ name: sheet.name, headers: [], rows: sheet.rows }));
const noText = (): Result<SourceTable[]> => refused({ code: 'IMPORT_NO_TEXT', message: 'This file is not a text.' });

const delimited = (delimiter?: string): ImportReader => (source) =>
  (source.text === undefined ? noText() : ok(tables([readDelimited(source.fileName, source.text, delimiter)])));

const json: ImportReader = (source) => {
  if (source.text === undefined) return noText();
  const sheets = readJson(source.fileName, source.text);
  return sheets ? ok(tables(sheets)) : refused({ code: 'IMPORT_JSON', message: 'This JSON is neither a list of rows nor an object of lists.' });
};

/** Plugs the text readers in; "xlsx" is plugged in by the composition root. */
export function registerTextReaders(plugins: Pick<Plugins, 'importReaders'>): void {
  plugins.importReaders.register('csv', delimited());
  plugins.importReaders.register('tsv', delimited('\t'));
  plugins.importReaders.register('paste', delimited());
  plugins.importReaders.register('json', json);
}

/** The format a file name says. */
export function formatOf(fileName: string): ImportFormat {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  // An old or binary workbook goes to the reader of workbooks, which says it only reads .xlsx and .xlsm.
  if (['xlsx', 'xlsm', 'xls', 'xlsb'].includes(extension)) return 'xlsx';
  if (extension === 'json') return 'json';
  if (extension === 'tsv' || extension === 'tab') return 'tsv';
  return 'csv';
}

/** Reads a source with the reader of its format. */
export function readSource(plugins: Pick<Plugins, 'importReaders'>, source: ImportSource, format: ImportFormat = formatOf(source.fileName)): Result<SourceSheet[]> {
  const reader = plugins.importReaders.get(format);
  if (!reader) return refused({ code: 'IMPORT_FORMAT', message: `No reader is plugged in for the format "${format}".`, params: { format } });
  const read = reader(source, { id: '', label: '', format, tables: [] });
  if (!read.ok) return read;
  return ok(read.value.map((table) => ({ name: table.name, rows: table.rows as SourceSheet['rows'] })));
}
