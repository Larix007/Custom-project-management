// A minimal .xlsx reader (plugged in as the import reader "xlsx"): every
// sheet of a workbook as rows of cells. fflate unzips the parts; the XML is
// read here: shared and inline strings, numbers, booleans, errors; a number
// under a date format is a date, one under a mask of zeros keeps its mask so
// a code keeps its leading zeros (R-IMP-03, R-IMP-24, C-IMP-56). Beside the
// values, a sheet says its formulas, its merged areas, the cells centred
// across a selection and whether it is hidden: what a layout reader needs to
// tell a total from a number and a heading from its columns (R-IMP-26..28).
import { strFromU8, unzipSync } from 'fflate';
import type { ImportReader, SourceTable } from '../../application/plugins/plugins';
import { isZeroMask, type SourceCell } from '../../domain/imports/cells';
import type { SheetLayout } from '../../domain/imports/estimate-content';
import { ok, refused, type Result } from '../../domain/model/records';
import { fromSerial } from '../../domain/util/dates';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text of an XML content or attribute: entities and the _xHHHH_ escapes of spreadsheets decoded. */
export function decodeXml(text: string): string {
  return text
    .replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, name: string) => {
      if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16));
      if (name.startsWith('#')) return String.fromCodePoint(Number(name.slice(1)));
      return ENTITIES[name] ?? whole;
    })
    .replace(/_x([0-9a-fA-F]{4})_/g, (_whole, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

const attribute = (tag: string, name: string): string | undefined => {
  const match = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return match ? decodeXml(match[1]!) : undefined;
};

/** The texts of the <t> elements of a fragment, joined (a rich text is several runs); phonetic runs are left out. */
function textRuns(fragment: string): string {
  const plain = fragment.replace(/<rPh[\s\S]*?<\/rPh>/g, '');
  let text = '';
  for (const match of plain.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) text += decodeXml(match[1]!);
  return text;
}

/** Column index from 0 of a cell reference ("AB12" -> 27). */
export function columnIndex(reference: string): number {
  let index = 0;
  for (const char of reference) {
    const code = char.charCodeAt(0);
    if (code < 65 || code > 90) break;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

/** True for a number format that shows a date or a time: day, month, year, hour or second letters outside quotes and brackets. */
export function isDateFormat(format: string): boolean {
  const bare = format.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
  return /[dmyhs]/i.test(bare) && !/^general$/i.test(bare.trim());
}

interface Styles { date: boolean[]; format: string[]; centered: boolean[] }

function readStyles(xml: string | undefined): Styles {
  const styles: Styles = { date: [], format: [], centered: [] };
  if (!xml) return styles;
  const custom = new Map<number, string>();
  for (const match of xml.matchAll(/<numFmt\s[^>]*>/g)) {
    const id = Number(attribute(match[0], 'numFmtId'));
    custom.set(id, attribute(match[0], 'formatCode') ?? '');
  }
  const cellXfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? '';
  for (const match of cellXfs.matchAll(/<xf\s[^>]*?(?:\/>|>([\s\S]*?)<\/xf>)/g)) {
    const id = Number(attribute(match[0].slice(0, match[0].indexOf('>') + 1), 'numFmtId') ?? 0);
    styles.centered.push(/<alignment\s[^>]*horizontal="centerContinuous"/.test(match[1] ?? ''));
    const format = custom.get(id) ?? '';
    styles.format.push(format);
    styles.date.push(custom.has(id) ? isDateFormat(format) : BUILTIN_DATE_FORMATS.has(id));
  }
  return styles;
}

/** "B3" -> [3, 2], from 1. */
function position(reference: string): [number, number] {
  return [Number(reference.replace(/^[A-Z]+/, '')) || 1, columnIndex(reference) + 1];
}

function readSheet(xml: string, shared: readonly string[], styles: Styles, date1904: boolean, layout: SheetLayout): SourceCell[][] {
  const rows: SourceCell[][] = [];
  const formulas: Record<string, string> = {};
  const centered: string[] = [];
  const sharedFormulas = new Map<string, string>();
  for (const match of xml.matchAll(/<mergeCell\s[^>]*>/g)) {
    const [first, last] = (attribute(match[0], 'ref') ?? '').split(':');
    if (!first) continue;
    const [top, left] = position(first);
    const [bottom, right] = position(last ?? first);
    (layout.merges ??= []).push([top, left, bottom, right]);
  }
  let nextRow = 0;
  for (const rowMatch of xml.matchAll(/<row(\s[^>]*)?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNumber = Number(attribute(rowMatch[1] ?? '', 'r') ?? nextRow + 1);
    nextRow = rowNumber;
    const cells: SourceCell[] = [];
    let nextColumn = 0;
    for (const cellMatch of (rowMatch[2] ?? '').matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = cellMatch[1] ?? '';
      const body = cellMatch[2] ?? '';
      const reference = attribute(tag, 'r');
      const column = reference ? columnIndex(reference) : nextColumn;
      nextColumn = column + 1;
      const type = attribute(tag, 't') ?? 'n';
      const style = Number(attribute(tag, 's') ?? 0);
      const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1];
      const at = `${rowNumber},${column + 1}`;
      if (styles.centered[style]) centered.push(at);
      const formula = /<f(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/f>)/.exec(body);
      if (formula) {
        // The cells that share a formula carry its text once: the others get the same one (its functions are what is read).
        const group = attribute(formula[1] ?? '', 'si');
        const text = decodeXml(formula[2] ?? '') || (group !== undefined ? sharedFormulas.get(group) ?? '' : '');
        if (group !== undefined && formula[2]) sharedFormulas.set(group, text);
        formulas[at] = `=${text}`;
      }
      let cell: SourceCell = null;
      if (type === 'inlineStr') cell = textRuns(body);
      else if (raw === undefined) cell = null;
      else if (type === 's') cell = shared[Number(raw)] ?? '';
      else if (type === 'str') cell = decodeXml(raw);
      else if (type === 'b') cell = raw.trim() === '1';
      else if (type === 'e') cell = { error: decodeXml(raw) };
      else {
        const number = Number(raw);
        if (!Number.isFinite(number)) cell = decodeXml(raw);
        else if (styles.date[style]) {
          const date = fromSerial(date1904 ? number + 1462 : number);
          cell = date ? { date } : number;
        } else if (isZeroMask(styles.format[style] ?? '')) cell = { number, format: styles.format[style]! };
        else cell = number;
      }
      if (cell === '') cell = null;
      while (cells.length < column) cells.push(null);
      cells[column] = cell;
    }
    while (rows.length < rowNumber - 1) rows.push([]);
    rows[rowNumber - 1] = cells;
  }
  if (Object.keys(formulas).length > 0) layout.formulas = formulas;
  if (centered.length > 0) layout.centered = centered;
  return rows;
}

/** Every sheet of a workbook, in the order of its tabs. */
export function readWorkbook(bytes: Uint8Array): Result<SourceTable[]> {
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes);
  } catch (error) {
    return refused({ code: 'IMPORT_XLSX', message: 'This file is not a workbook that can be read.', params: { problem: error instanceof Error ? error.message : String(error) } });
  }
  const part = (path: string): string | undefined => (parts[path] ? strFromU8(parts[path]!) : undefined);
  const workbook = part('xl/workbook.xml');
  if (!workbook) return refused({ code: 'IMPORT_XLSX', message: 'This file is not a workbook that can be read.', params: { problem: 'xl/workbook.xml' } });
  const targets = new Map<string, string>();
  for (const match of (part('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\s[^>]*>/g)) {
    const target = attribute(match[0], 'Target') ?? '';
    targets.set(attribute(match[0], 'Id') ?? '', target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const shared: string[] = [];
  for (const match of (part('xl/sharedStrings.xml') ?? '').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\/>/g)) shared.push(textRuns(match[1] ?? ''));
  const styles = readStyles(part('xl/styles.xml'));
  const date1904 = /<workbookPr[^>]*date1904="(?:1|true)"/.test(workbook);
  const tables: SourceTable[] = [];
  for (const match of workbook.matchAll(/<sheet\s[^>]*>/g)) {
    const name = attribute(match[0], 'name') ?? `Sheet${tables.length + 1}`;
    const xml = part(targets.get(attribute(match[0], 'r:id') ?? '') ?? `xl/worksheets/sheet${tables.length + 1}.xml`);
    if (xml === undefined) continue;
    const layout: SheetLayout = {};
    const state = attribute(match[0], 'state');
    if (state === 'hidden' || state === 'veryHidden') layout.hidden = true;
    const rows = readSheet(xml, shared, styles, date1904, layout);
    tables.push(Object.keys(layout).length > 0 ? { name, headers: [], rows, layout } : { name, headers: [], rows });
  }
  return ok(tables);
}

/** The import reader of workbooks. */
export const xlsxReader: ImportReader = (source) =>
  (source.bytes ? readWorkbook(source.bytes) : refused({ code: 'IMPORT_XLSX', message: 'This file is not a workbook that can be read.', params: { problem: source.fileName } }));
