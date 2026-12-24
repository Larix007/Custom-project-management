// A matrix over the Tracker fixture: the two sheets of the Schedule, read with plain English words.
import { matrixContext, type MatrixContext } from '../../../src/application/matrix/context';
import { applyEntries, type EntryReport, type MatrixEntry } from '../../../src/application/matrix/edits';
import { buildMatrix, type MatrixModel } from '../../../src/application/matrix/model';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import { defaultState, type MatrixState } from '../../../src/domain/matrix/view-state';
import { trackerFixture, type TrackerFixture } from '../work/support';

export interface MatrixFixture extends TrackerFixture {
  context(sheet: 'line' | 'project'): MatrixContext;
  model(sheet: 'line' | 'project', state?: Partial<MatrixState>): MatrixModel;
  type(sheet: 'line' | 'project', mode: string, entries: MatrixEntry[]): EntryReport;
  typeId(name: string): string;
}

export async function matrixFixture(): Promise<MatrixFixture> {
  const base = await trackerFixture();
  const context = (sheet: 'line' | 'project'): MatrixContext => matrixContext(base.services, { options: { sheet }, level: undefined })!;
  const stateOf = (sheet: 'line' | 'project', state: Partial<MatrixState> = {}): MatrixState => {
    const ctx = context(sheet);
    return { ...defaultState(ctx.options, ctx.sheet), ...state };
  };
  return {
    ...base, context,
    model: (sheet, state) => buildMatrix(context(sheet), stateOf(sheet, state), PLAIN_WORDS, { projectId: base.project.id, emptyTypes: true }),
    type: (sheet, mode, entries) => applyEntries(context(sheet), entries, { mode, words: PLAIN_WORDS, gesture: { label: 'change of cells' } }),
    typeId: (name) => base.ws.store.table('activityType').all().find((type) => type.name === name)!.id,
  };
}
