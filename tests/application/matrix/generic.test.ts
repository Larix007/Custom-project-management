// The same matrix engine on the generic pack: no types, no stages, no sourcing - a portfolio of projects typed in place.
import { describe, expect, it } from 'vitest';
import { matrixContext } from '../../../src/application/matrix/context';
import { fixedValue } from '../../../src/application/matrix/derivations';
import { applyEntries } from '../../../src/application/matrix/edits';
import { massSelection } from '../../../src/application/matrix/mass';
import { buildMatrix, knownTypeColumns } from '../../../src/application/matrix/model';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import { defaultState } from '../../../src/domain/matrix/view-state';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { genericFixture } from '../work/support';

describe('matrix on the generic pack', () => {
  it('F-SMX-01, R-SMX-01, R-SMX-03 the portfolio: one engine, rows = projects, fixed columns typed in place, no type column', async () => {
    const fx = await genericFixture();
    const view = GENERIC_PACK.views.find((candidate) => candidate.kind === 'matrix')!;
    const ctx = matrixContext(fx.services, view)!;
    expect(ctx.root).toBe(true);
    fx.ws.store.tx({ label: 'more' }, (w) => void w.insert('project', { code: 'CH2', name: 'Second' }));
    const state = defaultState(ctx.options, ctx.sheet);
    const model = buildMatrix(ctx, state, PLAIN_WORDS, { projectId: fx.project.id, emptyTypes: true });
    expect(model.rows.map((row) => row.record.code)).toEqual(['CH1', 'CH2']);
    expect(model.fixed.map((column) => column.code)).toEqual(['CODE', 'NAME', 'STATUS', 'OWNER', 'START', 'END']);
    expect(model.allTypes).toEqual([]);
    expect(knownTypeColumns(ctx)).toEqual([]);
    expect(fixedValue(model, model.fixed[1]!, model.rows[0]!, PLAIN_WORDS)).toBe('Chantier');
    const report = applyEntries(ctx, [
      { target: { kind: 'fixed', rowId: model.rows[0]!.id, code: 'NAME' }, value: 'Chantier nord' }, { target: { kind: 'fixed', rowId: model.rows[1]!.id, code: 'START' }, value: '2027-02-01' },
    ], { mode: state.mode, words: PLAIN_WORDS, gesture: { label: 'change' } });
    expect(report).toMatchObject({ written: 2, refusals: [] });
    expect(fx.ws.store.table('project').get(fx.project.id)!.name).toBe('Chantier nord');
    fx.ws.store.undo();
    expect(fx.ws.store.table('project').get(fx.project.id)!.name).toBe('Chantier');
    // A sheet of roots has no line to update in mass.
    expect(massSelection(model, [{ rowId: model.rows[0]!.id, kind: 'fixed' }])).toMatchObject({ ok: false, code: 'ROOT_ROWS' });
    // One project only when the view is asked for it.
    expect(buildMatrix(ctx, { ...state, scope: 'project' }, PLAIN_WORDS, { projectId: fx.project.id }).rows).toHaveLength(1);
  });
});
