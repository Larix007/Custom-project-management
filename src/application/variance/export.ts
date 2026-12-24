// The whole report as one table for a file (C-VAR-55, a web addition: the Tracker report is a sheet of the workbook): its title,
// its information line, then each section with its heading, its columns, its
// rows and its notes, in the order of the screen. Amounts and indices are
// numbers; a percentage is written as it reads.
import { cellFormat, cellNumber, cellText, PLAIN_SIGNS, type Report, type ReportSection, type Signs } from '../../domain/variance/report';
import type { SheetRow, SheetTable, SheetValue } from '../ports/tables';

const INDENT = '    ';

function sectionRows(section: ReportSection, width: number, signs: Signs): SheetRow[] {
  const pad = (cells: SheetValue[]): SheetValue[] => [...cells, ...Array<SheetValue>(Math.max(0, width - cells.length)).fill(null)];
  const rows: SheetRow[] = [
    { cells: pad([section.title]), heading: true },
    { cells: pad([section.labelTitle, ...section.columns.map((column) => column.title)]), heading: true },
  ];
  for (const row of section.rows) {
    const cells: SheetValue[] = [`${INDENT.repeat(row.depth)}${row.label}`];
    for (const column of section.columns) {
      const cell = row.cells[column.id];
      const format = cellFormat(column, cell);
      const numeric = format === 'text' || format === 'percent' || format === 'signedPercent' ? null : cellNumber(cell);
      cells.push(numeric ?? cellText(column, cell, signs));
    }
    rows.push({ cells: pad(cells), heading: row.bold === true, level: row.depth });
  }
  for (const note of section.notes) rows.push({ cells: pad([note]) });
  return rows;
}

/** The report as a sheet: the first column holds the labels, the others the measures of each section in turn. */
export function reportTable(report: Report, name: string, signs: Signs = PLAIN_SIGNS): SheetTable {
  const width = 1 + report.sections.reduce((most, section) => Math.max(most, section.columns.length), 1);
  const blank = (): SheetRow => ({ cells: Array<SheetValue>(width).fill(null) });
  const rows: SheetRow[] = [{ cells: [report.info.join('  --  '), ...Array<SheetValue>(width - 1).fill(null)] }];
  for (const section of report.sections) rows.push(blank(), ...sectionRows(section, width, signs));
  return {
    name,
    columns: [{ title: report.title, type: 'text', width: 340 }, ...Array.from({ length: width - 1 }, () => ({ title: '', type: 'money' as const, width: 150 }))],
    rows, frozenRows: 0,
  };
}
