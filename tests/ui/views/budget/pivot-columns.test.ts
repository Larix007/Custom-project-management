// What a cell of the Budget view looks like (C-BUD-46, C-BUD-47): the classes the
// stylesheet colours, on a Tracker workspace: a cell that takes an amount, a
// negative amount in a month and in the total of its row.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveEntry } from '../../../../src/application/budget/entries';
import { buildPivot, type PivotModel, type PivotRow } from '../../../../src/application/budget/pivot-model';
import type { PivotOptions } from '../../../../src/domain/budget/pivot-state';
import { trackerPack } from '../../../../src/packs/tracker';
import { cellClassOf, columnId, isNegativeCell, LABEL_ID, TOTAL_ID, type PivotColumns } from '../../../../src/ui/views/budget/pivot-columns';
import { budgetFixture, M, type BudgetFixture } from '../../../application/budget/support';

const OPTIONS = trackerPack.views.find((view) => view.id === 'budget')!.options as PivotOptions;
let f: BudgetFixture;
let model: PivotModel;
let columns: PivotColumns;
const rowOf = (label: string): PivotRow => model.rows.find((row) => row.label === label && row.role === 'direct')!;
const at = (header: string): string => columnId(model.headers.indexOf(header));

beforeEach(async () => {
  f = await budgetFixture();
  // A credit note of -50.00 in November and an invoice of 20.00 in December on TOOLING; 120.50 on QUALITY.
  saveEntry(f.services, f.step(M(2026, 11), -50, { type: 'MANAGED', category: 'TOOLING' }), { label: 'Entry' });
  saveEntry(f.services, f.step(M(2026, 12), 20, { type: 'MANAGED', category: 'TOOLING' }), { label: 'Entry' });
  saveEntry(f.services, f.step(M(2026, 11), 120.5, { type: 'MANAGED', category: 'QUALITY' }), { label: 'Entry' });
  model = buildPivot(f.services, OPTIONS, { layout: 'ACTUAL', from: '2026-10', to: '2026-12' }, f.project.id)!;
  const ids = model.columns.map((_column, index) => columnId(index));
  columns = { columns: [], ids: [LABEL_ID, ...ids, TOTAL_ID], indexOf: (id) => ids.indexOf(id) };
});

describe('the look of a cell of the Budget view', () => {
  it('C-BUD-47 a negative amount is marked in its month and in the total of its row; a positive one, an empty cell and a label are not', () => {
    expect(model.headers).toContain('Nov 2026');
    const tooling = rowOf('TOOLING');
    expect(tooling.amounts.total).toBe(-3000);
    expect(isNegativeCell(model, columns, tooling, at('Nov 2026'))).toBe(true);
    expect(isNegativeCell(model, columns, tooling, TOTAL_ID)).toBe(true);
    expect(isNegativeCell(model, columns, tooling, at('Dec 2026'))).toBe(false);
    expect(isNegativeCell(model, columns, tooling, at('Oct 2026'))).toBe(false);
    expect(isNegativeCell(model, columns, tooling, LABEL_ID)).toBe(false);
    const quality = rowOf('QUALITY');
    expect(isNegativeCell(model, columns, quality, at('Nov 2026'))).toBe(false);
    expect(isNegativeCell(model, columns, quality, TOTAL_ID)).toBe(false);
  });

  it('C-BUD-46, C-BUD-47 the classes of a cell: one that takes an amount, negative or not; the total of a row only when it is negative', () => {
    const tooling = rowOf('TOOLING');
    expect(cellClassOf(f.services, model, columns, tooling, at('Nov 2026'))).toBe('pivot-cell--entry pivot-cell--negative');
    expect(cellClassOf(f.services, model, columns, tooling, at('Dec 2026'))).toBe('pivot-cell--entry');
    expect(cellClassOf(f.services, model, columns, tooling, TOTAL_ID)).toBe('pivot-cell--negative');
    expect(cellClassOf(f.services, model, columns, rowOf('QUALITY'), TOTAL_ID)).toBeUndefined();
    expect(cellClassOf(f.services, model, columns, tooling, LABEL_ID)).toBeUndefined();
  });
});
