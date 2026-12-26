// The read model of a matrix on the Tracker pack: rows, fixed columns, type columns, cells by mode, computed columns.
// Oracles ported from Tst_Smx (TestCatalogueDefaults, TestResolveLayout, TestCurrentStepText, TestFixedText) and Tst_Views.
import { describe, expect, it } from 'vitest';
import { currentStep, fixedValue } from '../../../src/application/matrix/derivations';
import { columnByCode, layoutCodes, layoutDropped, layoutWithout, offeredColumns, resolveLayout } from '../../../src/domain/matrix/columns';
import { PLAIN_WORDS } from '../../../src/domain/matrix/options';
import { matrixFixture } from './support';

const codes = (columns: { code: string }[]): string => columns.map((column) => column.code).join('|');

describe('matrix read model (Tracker pack)', () => {
  it('R-SMX-06, R-SMX-07, R-SMX-08, C-SMX-01..03 the catalogue, the defaults and the key columns of the two sheets', async () => {
    const fx = await matrixFixture();
    const line = fx.context('line');
    const project = fx.context('project');
    expect(line.options.columns).toHaveLength(94);
    expect(codes(resolveLayout(line.options, line.sheet, []))).toBe('PN|T.NNPO|T.DVPM|T.SPACE|PART|PDESC|T.ENGINE|T.PPAP');
    expect(codes(resolveLayout(project.options, project.sheet, []))).toBe('PN|PNAME|P.MAM|P.BCM|P.ECAR|PIO');
    // A column of another sheet is dropped; a missing key comes back in front.
    expect(codes(resolveLayout(project.options, project.sheet, ['PART', 'PNAME', 'T.STAT']))).toBe('PN|PNAME');
    expect(codes(resolveLayout(line.options, line.sheet, ['T.STAT']))).toBe('PN|PART|T.STAT');
    expect(layoutDropped(project.options, project.sheet, ['PN', 'XYZ', 'ASNO', 'PNAME'])).toEqual(['XYZ', 'ASNO']);
    // R-SMX-07: the project sheet offers the Project family and Current Step; the line sheet everything but PSTEP.
    const offeredProject = offeredColumns(project.options, project.sheet).map((column) => column.code);
    expect(offeredProject).toContain('STEP');
    expect(offeredProject).toContain('PSTEP');
    expect(offeredProject).not.toContain('PART');
    const offeredLine = offeredColumns(line.options, line.sheet).map((column) => column.code);
    expect(offeredLine).toHaveLength(93);
    expect(offeredLine).not.toContain('PSTEP');
    // F-SMX-12: a key column is never removed.
    expect(layoutWithout(line.options, line.sheet, ['PN', 'PART', 'T.STAT'], 'PN')).toEqual(['PN', 'PART', 'T.STAT']);
    expect(layoutWithout(line.options, line.sheet, ['PN', 'PART', 'T.STAT'], 'T.STAT')).toEqual(['PN', 'PART']);
    expect(layoutCodes(resolveLayout(line.options, line.sheet, ['PN', 'PART']))).toEqual(['PN', 'PART']);
  });

  it('R-SMX-02, R-SMX-03, R-SMX-04 rows: lines of the project; a deleted line is not a row; a closed project without line is not listed', async () => {
    const fx = await matrixFixture();
    expect(fx.model('line').rows.map((row) => row.id)).toEqual([fx.x1.id, fx.x2.id]);
    fx.ws.store.tx({ label: 'more' }, (w) => {
      w.insert('project', { number: 'P-200', name: 'Beta' });
      w.insert('project', { number: 'P-300', name: 'Old', status: 'COMPLETED' });
      w.softDelete('transition', [fx.x2.id]);
    });
    expect(fx.model('line').rows.map((row) => row.id)).toEqual([fx.x1.id]);
    const all = fx.model('project', { scope: 'all' });
    expect(all.rows.map((row) => row.record.number)).toEqual(['P-100', 'P-200']);
    expect(fx.model('project', { scope: 'project' }).rows.map((row) => row.record.number)).toEqual(['P-100']);
  });

  it('R-SMX-05, R-SMX-09, R-SMX-10, C-SMX-29 type columns in the order of the catalogue; a hidden stage hides its columns but still counts', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    const sorts = model.allTypes.map((type) => type.sort ?? Infinity);
    expect([...sorts].sort((a, b) => a - b)).toEqual(sorts);
    const first = model.allTypes[0]!;
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: first.typeId }, value: '2027-03-01' }]);
    const hidden = fx.model('line', { hiddenStages: [first.stage!.id] });
    expect(hidden.types.some((type) => type.stage?.id === first.stage!.id)).toBe(false);
    expect(hidden.allTypes.some((type) => type.typeId === first.typeId)).toBe(true);
    // R-SMX-28: the current step still names the type of the hidden stage.
    expect(currentStep({ model: hidden, row: hidden.rows[0]!, words: PLAIN_WORDS })).toBe(`${first.stage!.name} - ${first.name}`);
    expect(hidden.orphans).toBe(0);
  });

  it('R-SMX-05 the items of ANOTHER project are not "not shown": only an item whose line is a row of no scope counts', async () => {
    const fx = await matrixFixture();
    const typeId = fx.model('line').allTypes[0]!.typeId;
    // Given a second project with its own line and an item on it.
    fx.ws.store.tx({ label: 'other project' }, (w) => {
      const project = w.insert('project', { number: 'P-200', name: 'Beta' });
      const part = w.insert('part', { number: '0332417139', description: 'Cover' });
      const line = w.insert('transition', { project: project.id, part: part.id });
      w.insert('activity', { project: project.id, transition: line.id, type: typeId });
    });
    // When the sheet shows this project only, then nothing is announced as not shown.
    expect(fx.model('line', { scope: 'project' }).orphans).toBe(0);
    expect(fx.model('line', { scope: 'all' }).orphans).toBe(0);
  });

  it('F-SMX-05, F-SMX-07, F-SMX-08, F-SMX-09, R-SMX-18..25 what a cell shows in each mode', async () => {
    const fx = await matrixFixture();
    const [a, b, c] = fx.model('line').allTypes.map((type) => type.typeId) as [string, string, string];
    fx.activity({ transition: fx.x1.id, type: a, forecastedCompletionDate: '2027-03-01', comments: 'Call them', forecastedTotalCost: 1250 });
    fx.activity({ transition: fx.x1.id, type: b, status: 'COMPLETED', forecastedCompletionDate: '2027-01-10', forecastedTotalCost: 50 });
    fx.activity({ transition: fx.x1.id, type: c });
    const dates = fx.model('line');
    expect(dates.cell(fx.x1.id, a).shown).toMatchObject({ value: '2027-03-01', date: true });
    expect(dates.cell(fx.x1.id, b).shown).toMatchObject({ value: 'Completed', state: 'done' });
    expect(dates.cell(fx.x1.id, c).shown).toMatchObject({ value: 'Missing', state: 'missing' });
    expect(dates.cell(fx.x2.id, a).shown.value).toBeNull();
    const comments = fx.model('line', { mode: 'comments' });
    expect(comments.cell(fx.x1.id, a).shown.value).toBe('Call them');
    expect(comments.cell(fx.x1.id, c).shown).toMatchObject({ value: '(no comment)', state: 'noText' });
    // R-SCH-87: a new activity holds the Default Lead Time of its type, copied; emptied, the cell shows the default, told apart (R-SMX-21).
    expect(fx.model('line', { mode: 'lead' }).cell(fx.x1.id, a).shown).toEqual({ value: fx.model('line').allTypes[0]!.defaultLead });
    fx.ws.store.tx({ label: 'Lead' }, (w) => w.update('activity', fx.model('line').cell(fx.x1.id, a).item!.id, { leadTime: null }));
    const lead = fx.model('line', { mode: 'lead' });
    expect(lead.cell(fx.x1.id, a).shown).toMatchObject({ value: lead.allTypes[0]!.defaultLead, state: 'default' });
    const cost = fx.model('line', { mode: 'cost' });
    expect(cost.cell(fx.x1.id, a).shown.value).toBe(1250);
    // R-SMX-24: the total of the row adds every item, closed ones included; a row without item has none.
    expect(cost.total(fx.x1.id)).toBe(1300);
    expect(cost.total(fx.x2.id)).toBeNull();
  });

  it('R-SMX-28..32, C-SMX-80 computed columns: current step, status with step, other current suppliers, first FUTURE line, demand of the year, flat text', async () => {
    const fx = await matrixFixture();
    const model0 = fx.model('line');
    const row = model0.rows[0]!;
    const column = (code: string) => columnByCode(model0.ctx.options, code)!;
    expect(fixedValue(model0, column('STEP'), row, PLAIN_WORDS)).toBe('');
    expect(fixedValue(model0, column('OCS'), row, PLAIN_WORDS)).toBeNull();
    const [a, b] = model0.allTypes;
    fx.activity({ transition: fx.x1.id, type: a!.typeId, status: 'COMPLETED' });
    fx.activity({ transition: fx.x1.id, type: b!.typeId });
    fx.ws.store.tx({ label: 'data' }, (w) => {
      const s1 = w.insert('supplier', { number: '100200', name: 'Acme' });
      const s2 = w.insert('supplier', { number: '100300', name: 'Borg' });
      w.insert('sourcing', { transition: fx.x1.id, role: 'CURRENT', supplier: s1.id });
      w.insert('sourcing', { transition: fx.x1.id, role: 'CURRENT', supplier: s2.id });
      w.insert('sourcing', { transition: fx.x1.id, role: 'FUTURE', supplier: s2.id, unitCost: 1250, toolingCost: 90000 });
      w.insert('partDemand', { part: fx.x1.part, year: 2027, quantity: 480 });
      w.insert('partDemand', { part: fx.x1.part, year: 2026, quantity: 100 });
      w.update('transition', fx.x1.id, { eceComments: 'First line\n\n  Second line ' });
    });
    const model = fx.model('line');
    const row1 = model.rows[0]!;
    expect(fixedValue(model, column('STEP'), row1, PLAIN_WORDS)).toBe(`${b!.stage!.name} - ${b!.name}`);
    expect(fixedValue(model, column('OCS'), row1, PLAIN_WORDS)).toBe(1);
    expect(fixedValue(model, column('T.UPRICE'), row1, PLAIN_WORDS)).toBe(1250);
    expect(fixedValue(model, column('T.TOOLING'), row1, PLAIN_WORDS)).toBe(90000);
    expect(fixedValue(model, column('T.DEMAND'), row1, PLAIN_WORDS)).toBe(480);
    expect(fixedValue(model, column('T.ECECOM'), row1, PLAIN_WORDS)).toBe('First line | Second line');
    expect(fixedValue(model, column('ASNAME'), row1, PLAIN_WORDS)).toBe('Acme');
    expect(fixedValue(model, column('FSNO'), row1, PLAIN_WORDS)).toBe('100300');
    expect(fixedValue(model, column('PNAME'), row1, PLAIN_WORDS)).toBe('Alpha');
    expect(fixedValue(model, column('PDESC'), row1, PLAIN_WORDS)).toBe('Bracket');
    // R-SMX-28: a closed line says its state; R-SMX-29: the project status with its step.
    fx.ws.store.tx({ label: 'close' }, (w) => void w.update('transition', fx.x1.id, { status: 'CANCELLED' }));
    const closed = fx.model('line');
    expect(fixedValue(closed, column('STEP'), closed.rows[0]!, PLAIN_WORDS)).toBe('Cancelled');
    const projects = fx.model('project');
    const p = projects.allTypes[0]!;
    fx.activity({ type: p.typeId });
    const again = fx.model('project');
    expect(fixedValue(again, column('PSTEP'), again.rows[0]!, PLAIN_WORDS)).toBe(`ACTIVE (${p.stage!.name} - ${p.name})`);
  });
});
