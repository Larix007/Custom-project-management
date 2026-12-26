// A minimal .xlsx writer (adapter of the SheetWriter port): one sheet, typed
// cells (texts inline, numbers, dates as serials, booleans), a bold header,
// column widths, frozen panes, an auto-filter on the header and the outline
// of grouped rows. The parts are the smallest set a spreadsheet opens
// without a repair prompt; fflate zips them.
import { strToU8, zipSync } from 'fflate';
import type { SheetColumn, SheetRow, SheetTable, SheetValue, SheetWriter } from '../../application/ports/tables';
import { isIsoDate, toSerial } from '../../domain/util/dates';

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const SHEET_NAME_MAX = 31;
const PIXELS_PER_CHARACTER = 7;
const DEFAULT_WIDTH = 140;

/** Indexes into cellXfs of styles.xml, in the order written there. */
const STYLE = { plain: 0, bold: 1, date: 2, money: 3, percent: 4, boldMoney: 5, boldPercent: 6, header: 7 } as const;

/**
 * Text made safe for XML (content and double-quoted attributes): reserved characters escaped, the control
 * characters XML 1.0 forbids dropped, and a text that looks like the _xHHHH_ escape of spreadsheets escaped itself (_x005F_), so that it reads back unchanged.
 */
export function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/_(?=x[0-9a-fA-F]{4}_)/g, '_x005F_')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** "A", "Z", "AA"… for a column index from 0. */
export function columnLetters(index: number): string {
  let letters = '';
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  return letters;
}

/** A sheet name a spreadsheet accepts: at most 31 characters, none of \ / ? * [ ] : and no quote at the ends. */
export function sheetName(name: string): string {
  const safe = name.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').slice(0, SHEET_NAME_MAX).trim();
  return safe.length > 0 ? safe : 'Sheet1';
}

function textCell(ref: string, text: string, style: number): string {
  if (text.length === 0) return style === STYLE.plain ? '' : `<c r="${ref}" s="${style}"/>`;
  return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
}

function numberCell(ref: string, value: number, style: number): string {
  return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${value}</v></c>`;
}

function cellXml(ref: string, value: SheetValue, column: SheetColumn, bold: boolean): string {
  const base = bold ? STYLE.bold : STYLE.plain;
  if (value === null || value === '') return bold ? `<c r="${ref}" s="${STYLE.bold}"/>` : '';
  if (typeof value === 'boolean') return `<c r="${ref}" t="b"${base ? ` s="${base}"` : ''}><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    if (column.type === 'money') return numberCell(ref, value, bold ? STYLE.boldMoney : STYLE.money);
    if (column.type === 'percent') return numberCell(ref, value, bold ? STYLE.boldPercent : STYLE.percent);
    return numberCell(ref, value, base);
  }
  if (column.type === 'date' && isIsoDate(value)) return numberCell(ref, toSerial(value), STYLE.date);
  return textCell(ref, value, base);
}

function rowXml(index: number, row: SheetRow, columns: readonly SheetColumn[]): string {
  const cells = columns.map((column, col) => cellXml(`${columnLetters(col)}${index}`, row.cells[col] ?? null, column, row.heading === true)).join('');
  const outline = row.level && row.level > 0 ? ` outlineLevel="${Math.min(7, row.level)}"` : '';
  return `<row r="${index}"${outline}>${cells}</row>`;
}

function sheetXml(table: SheetTable): string {
  const { columns } = table;
  const banded = columns.some((column) => column.band);
  const headerRows = banded ? 2 : 1;
  const rows: string[] = [];
  if (banded) {
    // The band is written over its first column only: the cells beside it stay empty.
    const cells = columns.map((column, col) => (column.band && column.band !== columns[col - 1]?.band
      ? textCell(`${columnLetters(col)}1`, column.band, STYLE.header) : `<c r="${columnLetters(col)}1" s="${STYLE.header}"/>`)).join('');
    rows.push(`<row r="1">${cells}</row>`);
  }
  rows.push(`<row r="${headerRows}">${columns.map((column, col) => textCell(`${columnLetters(col)}${headerRows}`, column.title, STYLE.header)).join('')}</row>`);
  table.rows.forEach((row, index) => rows.push(rowXml(headerRows + 1 + index, row, columns)));

  const lastColumn = columnLetters(Math.max(0, columns.length - 1));
  const lastRow = headerRows + table.rows.length;
  const xSplit = Math.max(0, Math.min(table.frozenColumns ?? 0, columns.length - 1));
  const ySplit = headerRows + Math.max(0, table.frozenRows ?? 0);
  const topLeft = `${columnLetters(xSplit)}${ySplit + 1}`;
  const pane = `<pane${xSplit > 0 ? ` xSplit="${xSplit}"` : ''} ySplit="${ySplit}" topLeftCell="${topLeft}" activePane="${xSplit > 0 ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>`;
  const cols = columns.map((column, col) =>
    `<col min="${col + 1}" max="${col + 1}" width="${Math.max(4, Math.round(((column.width ?? DEFAULT_WIDTH) / PIXELS_PER_CHARACTER) * 100) / 100)}" customWidth="1"/>`).join('');
  const outlined = table.rows.some((row) => (row.level ?? 0) > 0);
  return `${XML_HEAD}<worksheet xmlns="${MAIN_NS}">`
    + (outlined ? '<sheetPr><outlinePr summaryBelow="0"/></sheetPr>' : '')
    + `<dimension ref="A1:${lastColumn}${lastRow}"/>`
    + `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + (columns.length > 0 ? `<cols>${cols}</cols>` : '')
    + `<sheetData>${rows.join('')}</sheetData>`
    + (columns.length > 0 ? `<autoFilter ref="A${headerRows}:${lastColumn}${lastRow}"/>` : '')
    + '</worksheet>';
}

const STYLES_XML = `${XML_HEAD}<styleSheet xmlns="${MAIN_NS}">`
  + '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.##&quot; %&quot;"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFEDEEF0"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="8">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>'
  + '<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + '</cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';

/** The parts of the workbook, by their path in the archive. */
export function xlsxParts(table: SheetTable): Record<string, string> {
  const name = escapeXml(sheetName(table.name));
  return {
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + '</Types>',
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">`
      + `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML_HEAD}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">`
      + `<sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">`
      + `<Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/>`
      + `<Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES_XML,
    'xl/worksheets/sheet1.xml': sheetXml(table),
  };
}

export const xlsxWriter: SheetWriter = {
  xlsx(table) {
    const files: Record<string, Uint8Array> = {};
    for (const [path, xml] of Object.entries(xlsxParts(table))) files[path] = strToU8(xml);
    return zipSync(files, { level: 6 });
  },
};
