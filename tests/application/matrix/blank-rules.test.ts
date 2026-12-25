// The rules of a blank and of a named record in the cells of the Schedule (Smx_Fields.BlankProblem, ProjectProblem;
// Smx_Delete.PastedBlankRefusal, MixedMessage; Smx_MassPlan.MAX_CELL_TEXT), on the Tracker fixture.
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { applyMatrixClear, keepRecords, planMatrixClear } from '../../../src/application/matrix/clear';
import { massFields, massSelection, planMass } from '../../../src/application/matrix/mass';
import type { MassEntry } from '../../../src/domain/matrix/mass';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import { matrixFixture } from './support';

const item = (rowId: string, typeId: string) => ({ kind: 'item' as const, rowId, typeId });
const sub = (rowId: string, typeId: string, title: string) => ({ kind: 'sub' as const, rowId, typeId, title });
const fixed = (rowId: string, code: string) => ({ kind: 'fixed' as const, rowId, code });

describe('blanks and named records in the matrix (Tracker pack)', () => {
  it('R-SMX-54 Related Project takes the number of an existing project, a lost leading zero aside, in the registered spelling', async () => {
    const fx = await matrixFixture();
    fx.ws.store.tx({ label: 'other' }, (w) => void w.insert('project', { number: '00123', name: 'Other' }));
    const unknown = fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'P.REL'), value: 'nope' }]);
    expect(unknown.refusals[0]!.refusal.code).toBe('MX_NAMES_UNKNOWN');
    expect(refusalText(fx.ws.i18n, unknown.refusals[0]!.refusal)).toBe("Project Related Project: no project has the number 'nope'. Nothing was changed.");
    expect(fx.get('project', fx.project.id).relatedProject ?? null).toBeNull();
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'P.REL'), value: '123' }]).written).toBe(1);
    expect(fx.get('project', fx.project.id).relatedProject).toBe('00123');
    // A blank clears it: the column is not required.
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'P.REL'), value: null }]).written).toBe(1);
    expect(fx.get('project', fx.project.id).relatedProject ?? null).toBeNull();
  });

  it('R-SMX-52 a blank is refused on the closed lists T.STAT, P.TYPE, P.STAT, P.PHASE, P.GWT, P.CUR and PT.STAT, naming what is accepted', async () => {
    const fx = await matrixFixture();
    fx.ws.store.tx({ label: 'values' }, (w) => void w.update('project', fx.project.id, { type: fx.ws.lists.offered('PROJECT_TYPE')[0]!.value, status: 'ACTIVE' }));
    const before = { ...fx.get('project', fx.project.id) };
    for (const code of ['T.STAT', 'P.TYPE', 'P.STAT', 'P.PHASE', 'P.GWT', 'P.CUR']) {
      const report = fx.type('line', 'dates', [{ target: fixed(fx.x1.id, code), value: null }]);
      expect(report.refusals.map((refused) => refused.refusal.code), code).toEqual(['MX_BLANK_REQUIRED']);
    }
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'PT.STAT'), value: null }]).refusals).toHaveLength(1);
    const status = fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'P.STAT'), value: '' }]).refusals[0]!.refusal;
    expect(refusalText(fx.ws.i18n, status)).toMatch(/^Project Status cannot be empty \(accepted: ACTIVE, .*\)\. Nothing was changed\.$/);
    expect(fx.get('project', fx.project.id)).toMatchObject({ type: before.type, status: 'ACTIVE' });
    // A list that may be empty still is (Substantiation Type).
    expect(fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'SUBST'), value: null }]).refusals).toHaveLength(0);
  });

  it('R-SMX-64, R-SMX-63 a blank written over Completed or Cancelled changes nothing and says so; the date under the state is kept', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    const done = fx.activity({ transition: fx.x1.id, type: a, status: 'COMPLETED', forecastedCompletionDate: '2027-05-05' });
    const open = fx.activity({ transition: fx.x1.id, type: b, forecastedCompletionDate: '2027-06-01' });
    const task = fx.ws.store.tx({ label: 't' }, (w) => w.insert('task', { activity: open.id, title: 'Check', status: 'CANCELLED', forecastDate: '2027-04-04' }).id);
    // A pasted block: the value is written, the blank over the state is refused.
    const report = fx.type('line', 'dates', [{ target: item(fx.x1.id, a), value: '' }, { target: item(fx.x1.id, b), value: '2027-06-02' }, { target: sub(fx.x1.id, b, 'Check'), value: '' }]);
    expect(report.written).toBe(1);
    expect(report.refusals.map((refused) => refused.refusal.code)).toEqual(['MX_BLANK_ON_STATE', 'MX_BLANK_ON_STATE']);
    expect(refusalText(fx.ws.i18n, report.refusals[0]!.refusal)).toBe('A blank pasted on a cell showing a state (Completed, Cancelled) changes nothing. To delete the activity, select that cell alone and press Delete.');
    expect(refusalText(fx.ws.i18n, report.refusals[1]!.refusal)).toContain('To delete the task,');
    expect(fx.get('activity', done.id)).toMatchObject({ status: 'COMPLETED', forecastedCompletionDate: '2027-05-05' });
    expect(fx.get('task', task).forecastDate).toBe('2027-04-04');
    expect(fx.get('activity', open.id).forecastedCompletionDate).toBe('2027-06-02');
    // An open, dated item is still cleared by a blank.
    expect(fx.type('line', 'dates', [{ target: item(fx.x1.id, b), value: '' }]).written).toBe(1);
    expect(fx.get('activity', open.id).forecastedCompletionDate ?? null).toBeNull();
  });

  it('R-SMX-66 a Delete over dates and states: "No" clears the dates and the other cells only, the records stay', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    const dated = fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-01' });
    const done = fx.activity({ transition: fx.x1.id, type: b, status: 'COMPLETED', forecastedCompletionDate: '2027-02-01' });
    fx.type('line', 'dates', [{ target: fixed(fx.x1.id, 'T.NNPO'), value: 'N-1' }]);
    const model = fx.model('line');
    const plan = planMatrixClear(model, [item(fx.x1.id, a), item(fx.x1.id, b), fixed(fx.x1.id, 'T.NNPO')]);
    expect(plan.plan.items.map((rec) => rec.id)).toEqual([done.id]);
    expect(plan.plan.cleared.length + plan.blanks.length).toBe(2);
    const kept = keepRecords(plan);
    expect(kept.plan).toMatchObject({ items: [], subItems: [], question: '' });
    const depth = fx.ws.store.undoStack().length;
    expect(applyMatrixClear(model, kept, { label: 'Delete' }, PLAIN_WORDS)).toMatchObject({ deleted: 0, cleared: 2 });
    expect(fx.get('activity', dated.id).forecastedCompletionDate ?? null).toBeNull();
    expect(fx.get('transition', fx.x1.id).nnpoNumber ?? null).toBeNull();
    expect(fx.ws.store.isHidden('activity', done.id)).toBe(false);
    expect(fx.get('activity', done.id)).toMatchObject({ status: 'COMPLETED', forecastedCompletionDate: '2027-02-01' });
    // One gesture, one history entry.
    expect(fx.ws.store.undoStack().length).toBe(depth + 1);
    expect(fx.ws.i18n.t('matrix.delete.mixed', { cells: 2, records: 1 })).toContain('No     -- clear the 2 cell(s) only, nothing deleted');
  });

  it('R-SMX-73, C-SMX-66 Mass Update leaves a comment that would exceed 32 767 characters, and says that very figure', async () => {
    const fx = await matrixFixture();
    const [a, b] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string];
    // 29 980 characters + an appended note stay under the limit of a cell: written; 32 760 + the note would pass it.
    fx.activity({ transition: fx.x1.id, type: a, comments: 'x'.repeat(29980) });
    fx.activity({ transition: fx.x1.id, type: b, comments: 'y'.repeat(32760) });
    const model = fx.model('line');
    expect(model.ctx.options.massMaxText).toBe(32767);
    const selection = massSelection(model, [{ rowId: fx.x1.id, kind: 'item', typeId: a }, { rowId: fx.x1.id, kind: 'item', typeId: b }]);
    if (!selection.ok) throw new Error('selection refused');
    const comments = massFields(model, 'item').find((field) => field.kind === 'comment')!;
    const entries: MassEntry[] = [{ field: comments, value: 'z'.repeat(40), append: true }];
    const draft = planMass(model, selection, entries, false);
    expect(draft.plan.counts).toMatchObject({ tooLong: 1, writes: 1 });
    expect(draft.plan.refusals).toHaveLength(1);
    expect(fx.ws.i18n.t('matrix.mass.tooLong', { label: 'L', field: 'Comments', max: model.ctx.options.massMaxText })).toBe('L: Comments would exceed 32767 characters (the limit of a cell): left as is');
  });
});
