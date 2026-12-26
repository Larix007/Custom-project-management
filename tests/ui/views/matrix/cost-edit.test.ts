// A gesture over several cells of a mode of amounts, as the view answers it
// (Smx_CostView.HandleCells, Dom_CostView.SingleQuestion, ToolQuestion).
import { describe, expect, it } from 'vitest';
import type { EntryRefused } from '../../../../src/application/matrix/edits';
import type { App } from '../../../../src/ui/shell/app-model';
import { performGesture, type GestureOptions } from '../../../../src/ui/kit/grid/edits';
import { firstLocked, lockedQuestion, runCostGesture } from '../../../../src/ui/views/matrix/cost-edit';
import { PLAIN_WORDS } from '../../../../src/domain/matrix/options';
import { createI18n, refusalText } from '../../../../src/application/i18n/i18n';
import { MATRIX_TEXTS } from '../../../../src/application/matrix/texts';
import { trackerPack } from '../../../../src/packs/tracker/index';
import { GRID_TEXTS } from '../../../../src/ui/kit/grid/texts';
import { matrixFixture } from '../../../application/matrix/support';

const item = (rowId: string, typeId: string) => ({ kind: 'item' as const, rowId, typeId });

async function stage(answer: boolean) {
  const fx = await matrixFixture();
  // The engine texts come with the interface; the pack words its own over them.
  const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: { en: { ...GRID_TEXTS.en, ...MATRIX_TEXTS.en } } });
  const [a, b, c] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
  const open = fx.activity({ transition: fx.x1.id, type: a, forecastedTotalCost: 1000 });
  const closed = fx.activity({ transition: fx.x1.id, type: b, forecastedTotalCost: 50000, status: 'COMPLETED', actualCompletionDate: '2026-01-10' });
  const cancelled = fx.activity({ transition: fx.x2.id, type: b, forecastedTotalCost: 700, status: 'CANCELLED' });
  const other = fx.activity({ transition: fx.x2.id, type: a, forecastedTotalCost: 2000 });
  const asked: string[] = [];
  const notes: string[] = [];
  const opened: string[] = [];
  const t = (key: string, params?: Record<string, unknown>): string => i18n.t(key, params);
  const app = {
    ws: fx.ws, t, say: (refusal: EntryRefused['refusal']) => refusalText(i18n, refusal),
    notifier: { confirm: async (text: string) => { asked.push(text); return answer; }, note: (text: string) => void notes.push(text), inform: async () => undefined },
    state: () => ({ enabled: false }), run: async () => true, openRecord: (_entity: string, id: string) => void opened.push(id),
  } as unknown as App;
  const run = (cells: [ReturnType<typeof item>, string][]) => runCostGesture({
    app, model: fx.model('line', { mode: 'cost' }), title: 'Schedule', entries: cells.map(([target, value]) => ({ target, value })),
    options: { mode: 'cost', words: PLAIN_WORDS, gesture: { label: 'Edit' } }, columnOf: (target) => (target.kind === 'item' ? target.typeId : ''),
  });
  const cost = (id: string): unknown => fx.get('activity', id).forecastedTotalCost;
  return { fx, a, b, c, open, closed, cancelled, other, asked, notes, opened, run, cost, t, app };
}

describe('a gesture over several cost cells (R-SMX-48, R-SMX-49, R-SMX-60)', () => {
  it('R-SMX-49, R-SMX-60 every distinct refusal is told with its number of cells, and the first locked activity is offered by its label; nothing is written', async () => {
    const s = await stage(true);
    const history = s.fx.ws.store.undoStack().length;
    const reply = s.run([[item(s.fx.x1.id, s.a), '-10'], [item(s.fx.x2.id, s.a), '-20'], [item(s.fx.x1.id, s.b), '77'], [item(s.fx.x1.id, s.c), '5']]);
    expect(reply).toEqual({ refusals: [], asked: true });
    const [question] = s.asked as [string];
    const lines = question.split('\n\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('2 cells: The Forecasted Cost must be a number, 0 or more. Nothing was changed.');
    expect(lines[1]).toBe('This activity is Completed: its Forecasted Cost is not changed here. Nothing was changed.');
    expect(lines[2]).toMatch(/^No activity exists for this cell \(.+\): create it first \(right-click > Create Here\), then type its Forecasted Cost\. Nothing was changed\.$/);
    const label = s.fx.ws.store.table('activityType').get(s.b)!;
    expect(lines[3]).toMatch(/^Open the activity .+ \/ .+ - .+\?$/);
    expect(lines[3]).toContain(` - ${String(label.name ?? label.code)}?`);
    await Promise.resolve();
    expect(s.opened).toEqual([s.closed.id]);
    expect([s.cost(s.open.id), s.cost(s.closed.id)]).toEqual([1000, 50000]);
    expect(s.fx.ws.store.undoStack()).toHaveLength(history);
  });

  it('R-SMX-49 one locked cell alone: the short question; a cancelled activity says "Cancelled"', async () => {
    const s = await stage(false);
    s.run([[item(s.fx.x2.id, s.b), '9']]);
    expect(s.asked).toEqual(['This activity is Cancelled: its Forecasted Cost is not changed here. Open the activity?']);
    expect(s.opened).toEqual([]);
  });

  it('R-SMX-48 several amounts are asked once, then written in one history entry; No writes nothing; one amount is written at once', async () => {
    const text = 'Change the Forecasted Cost of 2 activities?\n\nEach amount becomes the Forecasted Cost of its activity, as in its form; Undo takes them all back.';
    const no = await stage(false);
    no.run([[item(no.fx.x1.id, no.a), '20'], [item(no.fx.x2.id, no.a), '30']]);
    await Promise.resolve();
    expect(no.asked).toEqual([text]);
    expect([no.cost(no.open.id), no.cost(no.other.id)]).toEqual([1000, 2000]);
    const s = await stage(true);
    const history = s.fx.ws.store.undoStack().length;
    // The third cell already shows its amount: it is not counted.
    expect(s.run([[item(s.fx.x1.id, s.a), '20'], [item(s.fx.x2.id, s.a), '30'], [item(s.fx.x1.id, s.b), '500']])).toEqual({ refusals: [], asked: true });
    await Promise.resolve();
    expect(s.asked).toEqual([text]);
    expect([s.cost(s.open.id), s.cost(s.other.id)]).toEqual([2000, 3000]);
    expect(s.fx.ws.store.undoStack()).toHaveLength(history + 1);
    expect(s.notes).toEqual(['Forecasted Cost of 2 activities updated.']);
    expect(s.run([[item(s.fx.x1.id, s.a), '']])).toEqual({ refusals: [], written: 1 });
    expect(s.cost(s.open.id)).toBe(0);
    expect(s.notes[1]).toBe('Forecasted Cost updated.');
  });

  it('R-SMX-60 the grid says what was really written: an all-or-nothing gesture refused writes 0 cells, not "the others"', async () => {
    const s = await stage(false);
    const columns = [s.a, s.b].map((id) => ({ id, title: id, kind: 'text' as const, value: () => null, editable: true, parse: (text: string) => ({ ok: true as const, value: text }) }));
    const options: GestureOptions<{ id: string }> = {
      rowId: (row) => row.id, lockedReason: '',
      onEdit: (batch) => s.run(batch.edits.map((edit) => [item(edit.rowId, edit.columnId), String(edit.value)])),
    };
    const report = performGesture([{ row: { id: s.fx.x1.id }, column: columns[0]!, text: '-1' }, { row: { id: s.fx.x2.id }, column: columns[0]!, text: '12' }], 'paste', options);
    expect(report).toMatchObject({ written: 0, refused: 1 });
    expect(s.cost(s.other.id)).toBe(2000);
    const asked = performGesture([{ row: { id: s.fx.x1.id }, column: columns[1]!, text: '1' }, { row: { id: s.fx.x2.id }, column: columns[0]!, text: '12' }], 'fill', options);
    expect(asked).toMatchObject({ written: 0, refused: 0 });
  });

  it('R-SMX-49 firstLocked takes the first locked cell; without one there is no question', () => {
    const refusal = (params: Record<string, unknown>): EntryRefused => ({ target: item('r', 't'), refusal: { code: 'X', message: 'No.', params } });
    expect(firstLocked([refusal({}), refusal({ tool: 'spread', item: '7', label: 'P - A' }), refusal({ tool: 'form', item: '8', label: 'P - B' })])).toEqual({ tool: 'spread', item: '7', label: 'P - A' });
    expect(lockedQuestion([refusal({})], 2, (key) => key, () => 'No.', 'Item')).toBe('');
  });
});
