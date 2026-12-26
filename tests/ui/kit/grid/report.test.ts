import { describe, expect, it } from 'vitest';
import { buildReport, groupRefusals, isWorthShowing, reportLines } from '../../../../src/ui/kit/grid/report';

const t = (key: string, params: Record<string, unknown> = {}): string => `${key}${Object.keys(params).length > 0 ? JSON.stringify(params) : ''}`;
const refusal = (reason: string) => ({ rowId: 'r', columnId: 'c', reason });

describe('the report of a gesture', () => {
  // R-SMX-60: each distinct refusal once, with the number of cells it concerns; here without the cap of five texts.
  it('groups the refusals by reason, in the order met, without a cap', () => {
    const many = Array.from({ length: 12 }, (_unused, index) => refusal(`Reason ${index % 7}`));
    const groups = groupRefusals(many);
    expect(groups).toHaveLength(7);
    expect(groups[0]).toEqual({ reason: 'Reason 0', count: 2 });
    expect(groups[6]).toEqual({ reason: 'Reason 6', count: 1 });
  });

  it('counts what was written: the cells sent minus those the use case refused', () => {
    const report = buildReport({ kind: 'paste', sent: 10, unchanged: 3, local: [refusal('Locked.'), refusal('Locked.')], answered: [refusal('Too late.')], clipped: 4 });
    expect(report).toEqual({
      kind: 'paste', written: 9, unchanged: 3, refused: 3, clipped: 4, skipped: 0,
      groups: [{ reason: 'Locked.', count: 2 }, { reason: 'Too late.', count: 1 }],
    });
  });

  it('is worth showing only when something was refused or left out', () => {
    expect(isWorthShowing(buildReport({ kind: 'paste', sent: 16, unchanged: 0, local: [], answered: [] }))).toBe(false);
    expect(isWorthShowing(buildReport({ kind: 'edit', sent: 0, unchanged: 0, local: [refusal('No.')], answered: [] }))).toBe(true);
    expect(isWorthShowing(buildReport({ kind: 'paste', sent: 1, unchanged: 0, local: [], answered: [], clipped: 1 }))).toBe(true);
    expect(isWorthShowing(buildReport({ kind: 'fill', sent: 1, unchanged: 0, local: [], answered: [], skipped: 2 }))).toBe(true);
  });

  it('writes one line for what was done, one per reason ("N cells: reason"), then what was left out', () => {
    const report = buildReport({
      kind: 'paste', sent: 5, unchanged: 0, local: [refusal('Locked.'), refusal('Locked.'), refusal('Not a date.')], answered: [], clipped: 2, skipped: 1,
    });
    expect(reportLines(report, t)).toEqual([
      'grid.report.paste{"count":5}', 'grid.report.cells{"count":2,"reason":"Locked."}', 'Not a date.', 'grid.pasteClipped{"count":2}', 'grid.report.skipped{"count":1}',
    ]);
    expect(reportLines(buildReport({ kind: 'clear', sent: 0, unchanged: 4, local: [], answered: [] }), t)).toEqual([]);
  });

  it('R-BUD-77 a gesture the view asks about first is not announced as written, and a view may word what was done in its own report', () => {
    expect(reportLines(buildReport({ kind: 'paste', sent: 2, unchanged: 0, local: [], answered: [], asked: true }), t)).toEqual([]);
    const said = buildReport({ kind: 'paste', sent: 2, unchanged: 0, local: [refusal('Not a number.')], answered: [refusal('One at a time.'), refusal('One at a time.')], said: '0 cell(s) updated.\nCells skipped:\n- 2 on the total.' });
    expect(isWorthShowing(said)).toBe(true);
    expect(reportLines(said, t)).toEqual(['0 cell(s) updated.', 'Cells skipped:', '- 2 on the total.', 'Not a number.']);
  });
});
