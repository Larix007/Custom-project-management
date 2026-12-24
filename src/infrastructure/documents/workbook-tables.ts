// The tables of a workbook (.xlsx, .xlsm), read by their NAME: each table
// (ListObject) gives its headers and its rows of cells, wherever its sheet is.
// The defined names that hold a constant are read too (a former workbook
// keeps its settings there). fflate unzips the parts; the XML is read with
// expressions, without any library, so that the reader runs everywhere.
import { strFromU8, unzipSync } from 'fflate';
import type { WorkbookContent, WorkbookTable } from '../../application/ports/attachments';
import { ok, refused, type Result } from '../../domain/model/records';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function unescapeXml(text: string): string {
  return text
    .replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, code: string) => (code.startsWith('#x') ? String.fromCodePoint(parseInt(code.slice(2), 16))
      : code.startsWith('#') ? String.fromCodePoint(Number(code.slice(1))) : ENTITIES[code]!))
    .replace(/_x([0-9a-fA-F]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

const attribute = (tag: string, name: string): string | undefined => {
  const match = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return match ? unescapeXml(match[1]!) : undefined;
};

/** The text of a string item: its <t> runs joined (the phonetic runs left out). */
function textOfItem(xml: string): string {
  const plain = xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '');
  let text = '';
  for (const run of plain.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) text += unescapeXml(run[1] ?? '');
  return text;
}

function columnIndex(reference: string): number {
  let index = 0;
  for (const ch of reference) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

function rangeOf(reference: string): { top: number; left: number; bottom: number; right: number } | null {
  const match = /^\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(reference);
  if (!match) return null;
  return {
    left: columnIndex(match[1]!), top: Number(match[2]), right: columnIndex(match[3] ?? match[1]!), bottom: Number(match[4] ?? match[2]),
  };
}

/** The cells of a sheet by row number: column index → value. */
function cellsOf(xml: string, strings: readonly string[]): Map<number, Map<number, unknown>> {
  const rows = new Map<number, Map<number, unknown>>();
  for (const cell of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const reference = attribute(cell[1]!, 'r');
    const body = cell[2];
    if (!reference || body === undefined) continue;
    const type = attribute(cell[1]!, 't') ?? 'n';
    const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1];
    let value: unknown = null;
    if (type === 'inlineStr') value = textOfItem(body);
    else if (raw === undefined) continue;
    else if (type === 's') value = strings[Number(raw)] ?? '';
    else if (type === 'str') value = unescapeXml(raw);
    else if (type === 'b') value = raw === '1';
    else if (type === 'e') value = null;
    else { const number = Number(raw); value = Number.isFinite(number) ? number : unescapeXml(raw); }
    if (value === null || value === '') continue;
    const rowNumber = Number(/\d+$/.exec(reference)?.[0] ?? 0);
    let row = rows.get(rowNumber);
    if (!row) { row = new Map(); rows.set(rowNumber, row); }
    row.set(columnIndex(reference), value);
  }
  return rows;
}

const resolvePath = (from: string, target: string): string => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const step of target.split('/')) {
    if (step === '..') parts.pop();
    else if (step !== '.') parts.push(step);
  }
  return parts.join('/');
};

/** Reads the tables and the constant names of a workbook; a binary workbook (.xlsb) is refused. */
export function readWorkbookTables(bytes: Uint8Array): Result<WorkbookContent> {
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes);
  } catch (error) {
    return refused({ code: 'WORKBOOK_UNREADABLE', message: 'The workbook could not be read.', params: { reason: error instanceof Error ? error.message : String(error) } });
  }
  if (parts['xl/workbook.bin']) return refused({ code: 'WORKBOOK_BINARY', message: 'A binary workbook (.xlsb) cannot be read here.' });
  const text = (path: string): string | undefined => (parts[path] ? strFromU8(parts[path]) : undefined);
  const workbook = text('xl/workbook.xml');
  if (workbook === undefined) return refused({ code: 'WORKBOOK_UNREADABLE', message: 'The workbook could not be read.', params: { reason: 'xl/workbook.xml is missing' } });
  const strings = [...(text('xl/sharedStrings.xml') ?? '').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\/>/g)].map((item) => textOfItem(item[1] ?? ''));

  const names: Record<string, string> = {};
  for (const item of workbook.matchAll(/<definedName\s([^>]*)>([\s\S]*?)<\/definedName>/g)) {
    const name = attribute(item[1]!, 'name');
    const formula = unescapeXml(item[2]!).trim().replace(/^=/, '');
    if (!name || name.startsWith('_xlnm.')) continue;
    const quoted = /^"((?:[^"]|"")*)"$/.exec(formula);
    if (quoted) names[name] = quoted[1]!.replace(/""/g, '"');
    else if (/^-?\d+(\.\d+)?$/.test(formula) || /^(TRUE|FALSE)$/i.test(formula)) names[name] = formula;
  }

  const tables: WorkbookTable[] = [];
  const sheetPaths = Object.keys(parts).filter((path) => /^xl\/worksheets\/[^/]+\.xml$/.test(path)).sort();
  for (const sheetPath of sheetPaths) {
    const relsPath = sheetPath.replace(/([^/]+)$/, '_rels/$1.rels');
    const rels = text(relsPath);
    if (!rels) continue;
    const tablePaths = [...rels.matchAll(/<Relationship\s([^>]*?)\/?>/g)]
      .filter((rel) => (attribute(rel[1]!, 'Type') ?? '').endsWith('/table'))
      .map((rel) => resolvePath(sheetPath, attribute(rel[1]!, 'Target') ?? ''));
    if (tablePaths.length === 0) continue;
    let cells: Map<number, Map<number, unknown>> | null = null;
    for (const tablePath of tablePaths) {
      const xml = text(tablePath);
      const head = xml ? /<table\s([^>]*)>/.exec(xml)?.[1] : undefined;
      const range = head ? rangeOf(attribute(head, 'ref') ?? '') : null;
      const name = head ? (attribute(head, 'name') ?? attribute(head, 'displayName')) : undefined;
      if (!xml || !head || !range || !name) continue;
      const headers = [...xml.matchAll(/<tableColumn\s([^>]*?)\/?>/g)].map((column) => attribute(column[1]!, 'name') ?? '');
      const headerRows = Number(attribute(head, 'headerRowCount') ?? '1');
      const totalRows = Number(attribute(head, 'totalsRowCount') ?? '0');
      cells ??= cellsOf(text(sheetPath) ?? '', strings);
      const rows: unknown[][] = [];
      for (let r = range.top + headerRows; r <= range.bottom - totalRows; r += 1) {
        const row = cells.get(r);
        rows.push(headers.map((_, i) => row?.get(range.left + i) ?? null));
      }
      tables.push({ name, headers, rows });
    }
  }
  return ok({ tables, names });
}
