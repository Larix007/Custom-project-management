// The .xlsx reader: what the writer of the application writes is read back,
// and a workbook made by hand shows the cases an import meets: shared strings,
// dates by their format, codes under a mask of zeros, errors, several sheets.
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readCode, readImportDate } from '../../../src/domain/imports/cells';
import { columnIndex, decodeXml, isDateFormat, readWorkbook, xlsxReader } from '../../../src/infrastructure/xlsx/reader';
import { xlsxWriter } from '../../../src/infrastructure/xlsx/writer';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function workbook(sheets: Record<string, string>, shared: string[] = []): Uint8Array {
  const names = Object.keys(sheets);
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(`${HEAD}<workbook ${NS}><sheets>${names.map((name, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${HEAD}<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
    'xl/sharedStrings.xml': strToU8(`${HEAD}<sst ${NS}>${shared.map((text) => `<si><t>${text}</t></si>`).join('')}<si><r><t>Rich </t></r><r><t xml:space="preserve">text</t></r></si></sst>`),
    'xl/styles.xml': strToU8(`${HEAD}<styleSheet ${NS}><numFmts count="2"><numFmt numFmtId="164" formatCode="0000000000"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/></numFmts>`
      + '<cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>'),
  };
  names.forEach((name, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`${HEAD}<worksheet ${NS}><sheetData>${sheets[name]}</sheetData></worksheet>`); });
  return zipSync(files);
}

describe('xlsx reader', () => {
  it('C-IMP-56 reads back the workbook the application writes: texts, numbers, dates and booleans', () => {
    const bytes = xlsxWriter.xlsx({
      name: 'Tasks', columns: [{ title: 'Title', type: 'text' }, { title: 'Due', type: 'date' }, { title: 'Cost', type: 'number' }, { title: 'Done', type: 'bool' }],
      rows: [{ cells: ['Write <spec> & "plan"', '2027-03-15', 1200.5, true] }, { cells: ['Second', null, 0, false] }],
    });
    const read = readWorkbook(bytes);
    if (!read.ok) throw new Error(read.refusal.message);
    expect(read.value).toHaveLength(1);
    expect(read.value[0]!.rows).toEqual([
      ['Title', 'Due', 'Cost', 'Done'],
      ['Write <spec> & "plan"', { date: '2027-03-15' }, 1200.5, true],
      ['Second', null, 0, false],
    ]);
  });

  it('R-IMP-03 keeps what an import must not guess: a code under its mask of zeros, a date by its format, an error as an error', () => {
    const bytes = workbook({
      Report: '<row r="2"><c r="A2" t="s"><v>0</v></c><c r="C2" t="s"><v>2</v></c></row>'
        + '<row r="3"><c r="A3" s="2"><v>332417130</v></c><c r="B3" s="1"><v>46032</v></c><c r="C3" s="3"><v>46032.75</v></c><c r="D3" t="e"><v>#N/A</v></c><c r="E3" t="str"><v>a&amp;b</v></c><c r="F3"><v>4500.1</v></c></row>',
      Other: '<row><c t="inlineStr"><is><t>x_x000D_y</t></is></c><c t="b"><v>1</v></c></row>',
    }, ['Instance number', 'unused']);
    const read = xlsxReader({ fileName: 'report.xlsx', bytes }, { id: 'p', label: 'p', format: 'xlsx', tables: [] });
    if (!read.ok) throw new Error(read.refusal.message);
    expect(read.value.map((table) => table.name)).toEqual(['Report', 'Other']);
    const rows = read.value[0]!.rows;
    expect(rows[0]).toEqual([]);
    expect(rows[1]).toEqual(['Instance number', null, 'Rich text']);
    expect(rows[2]).toEqual([{ number: 332417130, format: '0000000000' }, { date: '2026-01-10' }, { date: '2026-01-10' }, { error: '#N/A' }, 'a&b', 4500.1]);
    expect(readCode(rows[2]![0] as never)).toEqual({ ok: true, code: '0332417130' });
    expect(readImportDate(rows[2]![1] as never)).toBe('2026-01-10');
    expect(read.value[1]!.rows).toEqual([['x\ry', true]]);
  });

  it('R-IMP-24 refuses a file that is not a workbook, with a reason', () => {
    const read = readWorkbook(strToU8('not a zip'));
    expect(!read.ok && read.refusal.code).toBe('IMPORT_XLSX');
    expect(xlsxReader({ fileName: 'a.xlsx', text: 'x' }, { id: 'p', label: 'p', format: 'xlsx', tables: [] }).ok).toBe(false);
  });

  it('knows a date format from a number format, a column from a reference, a text from its escapes', () => {
    expect(['dd/mm/yyyy', 'yyyy\\-mm\\-dd', '[$-409]d\\-mmm\\-yy;@', 'h:mm'].map(isDateFormat)).toEqual([true, true, true, true]);
    expect(['0.00', '#,##0', '0000000000', '"day" 0', 'General', '0%'].map(isDateFormat)).toEqual([false, false, false, false, false, false]);
    expect(['A1', 'Z9', 'AA10', 'AB12'].map(columnIndex)).toEqual([0, 25, 26, 27]);
    expect(decodeXml('a &lt; b &amp;&amp; c &#233; &#xE9; _x0041_')).toBe('a < b && c é é A');
  });
});
