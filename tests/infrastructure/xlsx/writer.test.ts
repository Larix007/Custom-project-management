import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { SheetTable } from '../../../src/application/ports/tables';
import { readWorkbook } from '../../../src/infrastructure/xlsx/reader';
import { columnLetters, escapeXml, sheetName, xlsxParts, xlsxWriter } from '../../../src/infrastructure/xlsx/writer';

const TABLE: SheetTable = {
  name: 'Tasks',
  columns: [
    { title: 'Name', type: 'text', width: 210 }, { title: 'Cost', type: 'money', band: 'Budget' }, { title: 'Share', type: 'percent', band: 'Budget' },
    { title: 'Due', type: 'date' }, { title: 'Done', type: 'bool' }, { title: 'Hours', type: 'number' },
  ],
  rows: [
    { cells: ['Phase: Design (2)', 1251, null, null, null, 6.5], heading: true, level: 0 },
    { cells: ['A & B <c>', 1250.5, 12.5, '2026-02-01', true, 4], level: 1 },
    { cells: ['007', null, null, 'soon', false, null], level: 1 },
  ],
  frozenColumns: 1,
};
const sheet = (table: SheetTable): string => xlsxParts(table)['xl/worksheets/sheet1.xml']!;

describe('XLSX writer', () => {
  it('writes an archive a spreadsheet opens: the parts it needs, each well formed and declared', () => {
    const files = unzipSync(xlsxWriter.xlsx(TABLE));
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
    const types = strFromU8(files['[Content_Types].xml']!);
    for (const part of ['/xl/workbook.xml', '/xl/worksheets/sheet1.xml', '/xl/styles.xml']) expect(types).toContain(`PartName="${part}"`);
    expect(strFromU8(files['_rels/.rels']!)).toContain('Target="xl/workbook.xml"');
    expect(strFromU8(files['xl/_rels/workbook.xml.rels']!)).toContain('Target="worksheets/sheet1.xml"');
    expect(strFromU8(files['xl/workbook.xml']!)).toContain('<sheet name="Tasks" sheetId="1" r:id="rId1"/>');
    for (const bytes of Object.values(files)) {
      const xml = strFromU8(bytes);
      expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>')).toBe(true);
      // Every element opened is closed: as many "<x" as "</x" plus "/>".
      const opened = (xml.match(/<[A-Za-z]/g) ?? []).length;
      const closed = (xml.match(/<\/[A-Za-z]/g) ?? []).length + (xml.match(/\/>/g) ?? []).length;
      expect(opened).toBe(closed);
    }
  });

  it('writes texts inline and escaped, numbers as numbers, dates as serial days, booleans as booleans', () => {
    const xml = sheet(TABLE);
    expect(xml).toContain('<c r="A4" t="inlineStr"><is><t xml:space="preserve">A &amp; B &lt;c&gt;</t></is></c>');
    expect(xml).toContain('<c r="B4" s="3"><v>1250.5</v></c>');
    expect(xml).toContain('<c r="C4" s="4"><v>12.5</v></c>');
    // 2026-02-01 is day 46054 of the 1900 date system.
    expect(xml).toContain('<c r="D4" s="2"><v>46054</v></c>');
    expect(xml).toContain('<c r="E4" t="b"><v>1</v></c>');
    expect(xml).toContain('<c r="F4"><v>4</v></c>');
    // A code keeps its zeros, a date that is not one stays a text, an empty cell is not written.
    expect(xml).toContain('<c r="A5" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>');
    expect(xml).toContain('<c r="D5" t="inlineStr"><is><t xml:space="preserve">soon</t></is></c>');
    expect(xml).toContain('<c r="E5" t="b"><v>0</v></c>');
    expect(xml).not.toContain('r="B5"');
    expect(xml).not.toContain('r="F5"');
  });

  it('writes the bands over the titles, the header frozen with the frozen columns, a filter on the titles', () => {
    const xml = sheet(TABLE);
    expect(xml).toContain('<row r="1"><c r="A1" s="7"/><c r="B1" t="inlineStr" s="7"><is><t xml:space="preserve">Budget</t></is></c><c r="C1" s="7"/>');
    expect(xml).toContain('<c r="A2" t="inlineStr" s="7"><is><t xml:space="preserve">Name</t></is></c>');
    expect(xml).toContain('<pane xSplit="1" ySplit="2" topLeftCell="B3" activePane="bottomRight" state="frozen"/>');
    expect(xml).toContain('<autoFilter ref="A2:F5"/>');
    expect(xml).toContain('<dimension ref="A1:F5"/>');
    expect(xml).toContain('<col min="1" max="1" width="30" customWidth="1"/>');
  });

  it('writes the group rows in bold above their rows, which fold under them', () => {
    const xml = sheet(TABLE);
    expect(xml).toContain('<sheetPr><outlinePr summaryBelow="0"/></sheetPr>');
    expect(xml).toMatch(/<row r="3"><c r="A3" t="inlineStr" s="1">.*?<c r="B3" s="5"><v>1251<\/v><\/c><c r="C3" s="1"\/><c r="D3" s="1"\/><c r="E3" s="1"\/><c r="F3" s="1"><v>6.5<\/v><\/c><\/row>/);
    expect(xml).toContain('<row r="4" outlineLevel="1">');
  });

  it('writes a plain table without bands, frozen columns or outline', () => {
    const xml = sheet({ name: 'Plain', columns: [{ title: 'A', type: 'text' }], rows: [{ cells: ['x'] }], frozenRows: 1 });
    expect(xml).toContain('<pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>');
    expect(xml).toContain('<autoFilter ref="A1:A2"/>');
    expect(xml).not.toContain('outlinePr');
    expect(sheet({ name: 'Empty', columns: [], rows: [] })).toContain('<sheetData><row r="1"></row></sheetData>');
  });

  it('has a style for every index the cells use', () => {
    const styles = xlsxParts(TABLE)['xl/styles.xml']!;
    const count = Number(/<cellXfs count="(\d+)">/.exec(styles)![1]);
    expect((styles.match(/<xf [^>]*xfId="0"/g) ?? []).length).toBe(count);
    const used = Array.from(sheet(TABLE).matchAll(/ s="(\d+)"/g)).map((match) => Number(match[1]));
    expect(Math.max(...used)).toBeLessThan(count);
  });

  it('names columns as a spreadsheet does, and the sheet within what one accepts', () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(columnLetters)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
    expect(sheetName('Budget: 2026/2027 [draft]')).toBe('Budget 2026 2027 draft');
    expect(sheetName('x'.repeat(40))).toHaveLength(31);
    expect(sheetName("'quoted'")).toBe('quoted');
    expect(sheetName('///').length).toBeGreaterThan(0);
    expect(escapeXml('a<b>&"c"\u0001')).toBe('a&lt;b&gt;&amp;&quot;c&quot;');
  });

  it('R-IMP-24 a text that looks like the escape of a spreadsheet is escaped itself, and reads back unchanged', () => {
    expect(escapeXml('_x000D_')).toBe('_x005F_x000D_');
    const texts = ['_x000D_', '_x005F_x000D_', '_x000D_x000D_', 'a_xZZZZ_b', '_x12_', '&#10;_x0041_', "'- Note"];
    const bytes = xlsxWriter.xlsx({ name: 'T_x0041_', columns: [{ title: 'Text', type: 'text' }], rows: texts.map((text) => ({ cells: [text] })) });
    const file = readWorkbook(bytes);
    const read = file.ok ? file.value[0] : undefined;
    expect(read!.name).toBe('T_x0041_');
    expect(read!.rows.slice(1).map((row) => row[0])).toEqual(texts);
  });
});
