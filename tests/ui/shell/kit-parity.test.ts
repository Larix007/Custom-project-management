// Parity of the generic kit with the windows and sheet gestures of the
// Tracker shell (inventory 10), on its pure rules: the menus, the filter kept
// through a redraw, the report window, the date and colour pickers, a value
// pasted many times, a value typed again.
import { describe, expect, it } from 'vitest';
import { createCommandRegistry, type Ctx } from '../../../src/application/commands';
import type { Services } from '../../../src/application/ports/services';
import { parseColor } from '../../../src/domain/records/entry';
import { monthGrid, openingMonth, weekdayOrder } from '../../../src/ui/kit/calendar-rules';
import { planPaste } from '../../../src/ui/kit/grid/clipboard';
import { buildEdits } from '../../../src/ui/kit/grid/edits';
import { extendTo, selectCell } from '../../../src/ui/kit/grid/selection';
import type { GridColumn } from '../../../src/ui/kit/grid/types';
import { sanitizeViewState } from '../../../src/ui/kit/grid/view-state';
import { DIALOG_TEXT_LIMIT, LONG_QUESTION_CHARS, LONG_QUESTION_LINES, messageChannel, NOTE_LIMIT, noteText } from '../../../src/ui/kit/notify-rules';
import { harness } from '../../support/store';

describe('menus of a view (Rnd_Menu)', () => {
  it('F-APP-10 R-APP-32 an entry is the command of the same id; a separator never opens, closes or doubles; an entry that cannot run stays, greyed, and says why', () => {
    const h = harness();
    const registry = createCommandRegistry();
    registry.registerAll([
      { id: 'activity.close', label: 'Close Activity', writes: true, group: 'activity', run: () => undefined },
      { id: 'activity.open', label: 'Open...', writes: false, group: 'activity', enabled: (ctx) => ((ctx.selection?.ids.length ?? 0) > 0 ? true : 'Select an activity first.'), run: () => undefined },
      { id: 'view.refresh', label: 'Refresh', writes: false, group: 'view', run: () => undefined },
    ]);
    const ctx: Ctx = { services: { store: h.store } as unknown as Services };
    const lines = ['-', 'activity.close', 'activity.open', '-', '-', 'not.a.command', 'view.refresh', '-'];
    expect(registry.menu(lines, ctx).map((item) => (item.kind === 'separator' ? '-' : `${item.label}${item.enabled ? '' : ` (${item.reason})`}`))).toEqual([
      'Close Activity', 'Open... (Select an activity first.)', '-', 'Refresh',
    ]);
    // Flag W of the Tracker: a command that writes is greyed in read-only, with the reason that heads the menu.
    h.store.setReadOnly('locked by someone else');
    expect(registry.menu(lines, ctx).map((item) => (item.kind === 'separator' ? '-' : [item.id, item.enabled, item.reason]))).toEqual([
      ['activity.close', false, 'Read-only: locked by someone else'], ['activity.open', false, 'Select an activity first.'], '-', ['view.refresh', true, undefined],
    ]);
  });
});

describe('the filter of the user through a redraw (Rnd_Filter)', () => {
  it('F-APP-13 R-APP-37 a filter is put back on the column of the same id; one whose column is gone is reported, never lost in silence', () => {
    const stored = {
      filters: { status: { kind: 'values', values: ['OPEN'] }, formerColumn: { kind: 'values', values: ['x'] } },
      sort: [{ columnId: 'due', dir: 'asc' }],
    };
    const cleaned = sanitizeViewState(stored, ['status', 'due', 'name']);
    expect(cleaned.state.filters).toEqual({ status: { kind: 'values', values: ['OPEN'] } });
    expect(cleaned.state.sort).toEqual([{ columnId: 'due', dir: 'asc' }]);
    expect(cleaned.dropped).toEqual(['formerColumn']);
    // Nothing changed in the columns: the view is kept as it is, nothing to report.
    expect(sanitizeViewState(cleaned.state, ['status', 'due', 'name']).dropped).toEqual([]);
  });
});

describe('the report window (frm_report, App_Errors)', () => {
  it('F-APP-27 C-APP-25 a long text goes to the report window: a question over 8 lines or 400 characters, a message over 1000; a note is cut at 250', () => {
    expect([LONG_QUESTION_LINES, LONG_QUESTION_CHARS, DIALOG_TEXT_LIMIT, NOTE_LIMIT]).toEqual([8, 400, 1000, 250]);
    expect(messageChannel('question', Array.from({ length: 8 }, () => 'line').join('\n'))).toBe('dialog');
    expect(messageChannel('question', Array.from({ length: 9 }, () => 'line').join('\n'))).toBe('report');
    expect(messageChannel('question', 'x'.repeat(400))).toBe('dialog');
    expect(messageChannel('question', 'x'.repeat(401))).toBe('report');
    expect(messageChannel('message', 'x'.repeat(1000))).toBe('dialog');
    expect(messageChannel('message', 'x'.repeat(1001))).toBe('report');
    expect(noteText('x'.repeat(300)).length).toBeLessThanOrEqual(250);
  });
});

describe('the date picker (frm_date_picker)', () => {
  it('F-APP-28 C-APP-69 a week may start on Sunday as in the Tracker; a day is written yyyy-mm-dd; any year is reached', () => {
    // Days are numbered as ISO does: 1 Monday ... 7 Sunday.
    expect(weekdayOrder(7)).toEqual([7, 1, 2, 3, 4, 5, 6]);
    const june = monthGrid(2026, 6, 7);
    // Every week starts on a Sunday, and the days are ISO dates.
    for (const week of june) expect(new Date(`${week[0]!.iso}T00:00:00Z`).getUTCDay()).toBe(0);
    expect(june.flat().find((day) => day.inMonth)?.iso).toBe('2026-06-01');
    for (const day of june.flat()) expect(day.iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The picker opens on the date held, even far outside "two years back, ten ahead"; an unreadable content opens on today.
    expect(openingMonth('2051-02-03', '2026-06-15')).toEqual({ year: 2051, month: 2 });
    expect(openingMonth('not a date', '2026-06-15')).toEqual({ year: 2026, month: 6 });
    expect(openingMonth('', '2026-06-15')).toEqual({ year: 2026, month: 6 });
  });
});

describe('the colour picker (swatch beside a #RRGGBB entry)', () => {
  it('F-APP-29 the swatch takes the colour as soon as the text reads as one; a text that does not read leaves a neutral swatch marked "?"', () => {
    // ColorSwatch paints parseColor(value) and writes "?" when a non-empty text gives nothing.
    expect(parseColor('#305496')).toBe('#305496');
    expect(parseColor('305496')).toBe('#305496');
    expect(parseColor('not a colour')).toBeNull();
    expect(parseColor('#12')).toBeNull();
  });
});

describe('copy, cut and paste in a view (App_Clip)', () => {
  it('F-APP-34 one value copied is pasted as many times as wanted, on every cell of each selection', () => {
    const bounds = { rows: 6, cols: 4 };
    const once = planPaste([['2026-06-01']], selectCell({ row: 0, col: 1 }), bounds);
    const again = planPaste([['2026-06-01']], extendTo(selectCell({ row: 2, col: 1 }), { row: 4, col: 1 }), bounds);
    expect(once.targets.map((target) => `${target.row}:${target.col}=${target.text}`)).toEqual(['0:1=2026-06-01']);
    expect(again.targets.map((target) => `${target.row}:${target.col}=${target.text}`)).toEqual(['2:1=2026-06-01', '3:1=2026-06-01', '4:1=2026-06-01']);
  });
});

describe('typing in a view (App_Router)', () => {
  it('F-APP-11 an entry goes to the column that owns the cell; one that puts the same value back writes nothing', () => {
    interface Row { id: string; name: string }
    const name: GridColumn<Row> = { id: 'name', title: 'Name', kind: 'text', value: (row) => row.name, editable: true };
    const fixed: GridColumn<Row> = { id: 'id', title: 'Id', kind: 'text', value: (row) => row.id };
    const row: Row = { id: 'a', name: 'Alpha' };
    const same = buildEdits([{ row, column: name, text: 'Alpha' }], (item) => item.id);
    expect([same.edits, same.unchanged]).toEqual([[], 1]);
    const changed = buildEdits([{ row, column: name, text: 'Beta' }, { row, column: fixed, text: 'z' }], (item) => item.id);
    expect(changed.edits.map((edit) => [edit.rowId, edit.columnId, edit.value])).toEqual([['a', 'name', 'Beta']]);
  });
});
