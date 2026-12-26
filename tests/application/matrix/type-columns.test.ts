// R-SMX-09: which types have a column (Smx_Index: the types of the activities met), and the command of the batch creation.
import { describe, expect, it } from 'vitest';
import type { Command, Ctx } from '../../../src/application/commands';
import { MATRIX_TEXTS } from '../../../src/application/matrix/texts';
import { buildMatrix } from '../../../src/application/matrix/model';
import { defaultState } from '../../../src/domain/matrix/view-state';
import { PLAIN_WORDS, readMatrixOptions } from '../../../src/domain/matrix/options';
import { labels } from '../../../src/packs/tracker/labels';
import { matrixFeature } from '../../../src/packs/tracker/features/matrix';
import type { App } from '../../../src/ui/shell/app-model';
import { batchCommands } from '../../../src/ui/views/matrix/batch-command';
import { matrixFixture, type MatrixFixture } from './support';

/** The type columns as the view draws them: `emptyTypes` follows the option of the pack. */
const columnsOf = (fx: MatrixFixture, projectId: string): string[] => {
  const ctx = fx.context('line');
  return buildMatrix(ctx, defaultState(ctx.options, ctx.sheet), PLAIN_WORDS, { projectId, emptyTypes: ctx.options.typeColumns === 'all' }).types.map((type) => type.typeId);
};

describe('one column per type met (R-SMX-09)', () => {
  it('R-SMX-09 without an activity the PN Level Schedule has no type column; the first activity of a type brings its column, and only that one, whatever the project shown', async () => {
    const fx = await matrixFixture();
    expect(readMatrixOptions(matrixFeature)!.typeColumns).toBe('met');
    expect(columnsOf(fx, fx.project.id)).toEqual([]);
    const type = fx.typeId('NRE');
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: type }, value: '2027-03-15' }]);
    expect(columnsOf(fx, fx.project.id)).toEqual([type]);
    const other = fx.ws.store.tx({ label: 'other' }, (w) => w.insert('project', { number: 'P-200', name: 'Other' }));
    expect(columnsOf(fx, other.id)).toEqual([type]);
    fx.ws.store.undo();
    fx.ws.store.undo();
    expect(columnsOf(fx, fx.project.id)).toEqual([]);
  });

  it('R-SMX-09 a pack that says nothing keeps every active type: typing in an empty column creates the first item', () => {
    const { typeColumns: _met, ...rest } = matrixFeature as unknown as Record<string, unknown>;
    expect(readMatrixOptions(rest)!.typeColumns).toBe('all');
  });
});

describe('the command of the batch creation (F-SCH-35)', () => {
  it('F-SCH-35 (Sch_Batch.RunWizard) offered wherever the user is; without a PN Level it says why it has nothing to add to', async () => {
    const fx = await matrixFixture();
    const app = { ws: fx.services, t: (key: string) => labels[key] ?? MATRIX_TEXTS.en[key] ?? key, currentProject: () => fx.project.id } as unknown as App;
    const command = batchCommands(app)[0] as Command;
    expect([command.id, command.writes, command.available!(), command.enabled!({} as Ctx)]).toEqual(['matrix.batch', true, true, true]);
    fx.ws.store.softDelete('transition', [fx.x1.id, fx.x2.id], { label: 'Delete' });
    const reason = command.enabled!({} as Ctx);
    expect(typeof reason === 'string' && !reason.startsWith('matrix.')).toBe(true);
  });
});
