// What the .xlsx reader says of a sheet beside its values: its formulas, its
// merged areas, the cells centred across a selection, a hidden sheet. An
// estimate workbook written cell by cell is read to its content through the
// same reader (R-IMP-25..28).
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readEstimateSource } from '../../../src/application/imports/estimate';
import { createPlugins } from '../../../src/application/plugins/plugins';
import type { EstimateSheet } from '../../../src/domain/imports/estimate-content';
import { readWorkbook, xlsxReader } from '../../../src/infrastructure/xlsx/reader';
import { eceEstimate } from '../../../src/packs/tracker/features/imports-ece';
import { trackerFixture } from '../../application/work/support';
import { estimateSheet } from '../../packs/tracker-estimate-support';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const letter = (column: number): string => String.fromCharCode(64 + column);

/** The sheet as Excel writes it: inline texts, numbers, formulas with their cached value, merged areas after the data. */
function sheetXml(sheet: EstimateSheet, centeredAt: string[] = []): string {
  const rows = sheet.rows.map((cells, r) => {
    const body = cells.map((value, c) => {
      const at = `${letter(c + 1)}${r + 1}`;
      const formula = sheet.layout?.formulas?.[`${r + 1},${c + 1}`];
      const style = centeredAt.includes(at) ? ' s="1"' : '';
      if (value === undefined || value === null) return '';
      if (typeof value === 'number') return `<c r="${at}"${style}>${formula ? `<f>${formula.slice(1)}</f>` : ''}<v>${value}</v></c>`;
      return `<c r="${at}"${style} t="inlineStr"><is><t>${String(value)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${body}</row>`;
  }).join('');
  const merges = (sheet.layout?.merges ?? []).map(([top, left, bottom, right]) => `<mergeCell ref="${letter(left!)}${top}:${letter(right!)}${bottom}"/>`).join('');
  return `${HEAD}<worksheet ${NS}><sheetData>${rows}</sheetData>${merges === '' ? '' : `<mergeCells count="1">${merges}</mergeCells>`}</worksheet>`;
}

function estimateWorkbook(sheets: Array<{ sheet: EstimateSheet; hidden?: boolean; centered?: string[] }>): Uint8Array {
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(`${HEAD}<workbook ${NS}><sheets>${sheets.map(({ sheet, hidden }, i) => `<sheet name="${sheet.name}" sheetId="${i + 1}"${hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${HEAD}<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
    'xl/styles.xml': strToU8(`${HEAD}<styleSheet ${NS}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="0" applyAlignment="1"><alignment horizontal="centerContinuous"/></xf></cellXfs></styleSheet>`),
  };
  sheets.forEach(({ sheet, centered }, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheet, centered)); });
  return zipSync(files);
}

describe('xlsx reader: the layout of a sheet', () => {
  it('R-IMP-28 C-IMP-16 hands over the formulas, the merged areas, the cells centred across and the hidden sheets beside the values', () => {
    const visible = estimateSheet({ name: 'ECE' });
    const read = readWorkbook(estimateWorkbook([{ sheet: estimateSheet({ name: 'Old' }), hidden: true }, { sheet: visible, centered: ['E1'] }]));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const [old, ece] = read.value;
    expect(old!.layout?.hidden).toBe(true);
    expect(ece!.layout?.hidden).toBeUndefined();
    expect(ece!.layout?.merges).toEqual([[1, 5, 1, 6]]);
    expect(ece!.layout?.centered).toEqual(['1,5']);
    expect(ece!.layout?.formulas).toEqual(visible.layout?.formulas);
    expect(ece!.rows[1]![0]).toBe('Part number');
    // A plain workbook says nothing more than its values.
    const plain = readWorkbook(estimateWorkbook([{ sheet: { name: 'Plain', rows: [['a', 1]] } }]));
    expect(plain.ok && plain.value[0]!.layout).toBeUndefined();
  });

  it('R-IMP-25 R-IMP-26 F-IMP-04 reads an estimate workbook to its content through the reader of the application: the visible sheet, its columns, its totals', async () => {
    const fx = await trackerFixture();
    const plugins = createPlugins();
    plugins.importReaders.register('xlsx', xlsxReader);
    const bytes = estimateWorkbook([{ sheet: estimateSheet({ name: 'Old', design: 99 }), hidden: true }, { sheet: estimateSheet({ name: 'ECE' }) }]);
    const read = readEstimateSource(plugins, fx.services as never, eceEstimate, { fileName: 'ECE-A.xlsx', bytes });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect([read.value.fileName, read.value.sheetName]).toEqual(['ECE-A.xlsx', 'ECE']);
    expect(read.value.columns.map((column) => `${column.category}/${column.type}`)).toEqual(['Engineering/Design', 'Engineering/Testing', 'Generic activities/Project management', 'Material/Raw material']);
    expect(read.value.workRows[0]!.hours).toEqual({ 5: 10, 6: 5, 7: 8 });
    expect(read.value.fileTotals['Labour']).toEqual({ label: 'Estimates total cost', amount: 3300 });
    // No workbook, no reading: said in the words of the pack.
    const text = readEstimateSource(plugins, fx.services as never, eceEstimate, { fileName: 'notes.csv', text: 'a;b' });
    expect(!text.ok && text.refusal.message).toBe('The ECE estimate is read from an Excel workbook (.xlsx, .xlsm): notes.csv is not one.');
    const other = readEstimateSource(plugins, fx.services as never, eceEstimate, { fileName: 'plain.xlsx', bytes: estimateWorkbook([{ sheet: { name: 'Plain', rows: [['a', 1]] } }]) });
    expect(other.ok).toBe(false);
  });
});
