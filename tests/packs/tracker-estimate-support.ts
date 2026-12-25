// A small ECE estimate sheet, as the workbook reader hands it over: the top
// table (categories over types, one row per part), the work table (hours per
// column, a rate per row), the totals of the file and the Material table.
import type { SourceCell } from '../../src/domain/imports/cells';
import type { EstimateSheet } from '../../src/domain/imports/estimate-content';

export interface SheetOptions {
  /** Part number -> the columns checked ('design', 'testing'). */
  parts?: Array<[string, string[]]>;
  design?: number;
  testing?: number;
  generic?: number;
  steel?: number;
  rate?: number;
  qty?: Record<string, number>;
  name?: string;
  /** A comment on the work row, under a Comments column of the work table. */
  comment?: string;
  /** The labour total the file writes, when it is not the one of its rows. */
  labourTotal?: number;
}

/** Columns: A part / label, B rate, C cost, D hours, E Engineering|Design, F Engineering|Testing, G Generic activities|Project management, H Information|Qty of new hardware, I Material|Raw material. */
export function estimateSheet(options: SheetOptions = {}): EstimateSheet {
  const parts = options.parts ?? [['0332417130', ['design', 'testing']], ['0332417131', ['design']]];
  const rate = options.rate ?? 100;
  const [design, testing, generic, steel] = [options.design ?? 10, options.testing ?? 5, options.generic ?? 8, options.steel ?? 500];
  const rows: SourceCell[][] = [];
  const formulas: Record<string, string> = {};
  const put = (row: number, cells: Record<string, SourceCell>): void => {
    const line = (rows[row - 1] ??= []);
    for (const [letter, value] of Object.entries(cells)) line['ABCDEFGHIJ'.indexOf(letter)] = value;
  };
  put(1, { E: 'Engineering', G: 'Generic activities', H: 'Information', I: 'Material' });
  put(2, { A: 'Part number', B: 'Total rate / hr', C: 'Total cost per P/N', D: 'Total hours per P/N', E: 'Design', F: 'Testing', G: 'Project management', H: 'Qty of new hardware', I: 'Raw material' });
  let row = 3;
  for (const [number, checked] of parts) {
    put(row, { A: number, ...(checked.includes('design') ? { E: 'x' } : {}), ...(checked.includes('testing') ? { F: 'x' } : {}), ...(options.qty?.[number] !== undefined ? { H: options.qty[number]! } : {}) });
    row += 1;
  }
  put(row, { A: 'Test repeats' });
  row += 2;
  put(row, { A: 'Activity', C: 'Total cost per dept', ...(options.comment !== undefined ? { J: 'Comments' } : {}) });
  put(row + 1, { A: 'Mechanical Engrg' });
  put(row + 2, { A: 'Design work', B: rate, E: design, F: testing, G: generic, ...(options.comment !== undefined ? { J: options.comment } : {}) });
  put(row + 3, { A: 'Total hours per activity', E: design, F: testing });
  formulas[`${row + 3},5`] = `=SUM(E${row + 2}:E${row + 2})`;
  formulas[`${row + 3},6`] = `=SUM(F${row + 2}:F${row + 2})`;
  const hours = design * parts.filter(([, checked]) => checked.includes('design')).length + testing * parts.filter(([, checked]) => checked.includes('testing')).length + generic;
  put(row + 4, { A: 'Estimates total cost', C: options.labourTotal ?? hours * rate });
  put(row + 6, { A: 'Material' });
  put(row + 7, { A: 'Steel', I: steel });
  put(row + 8, { A: 'Total material cost', C: steel });
  for (let at = 0; at < rows.length; at++) rows[at] ??= [];
  return { name: options.name ?? 'ECE', rows, layout: { formulas, merges: [[1, 5, 1, 6]] } };
}
