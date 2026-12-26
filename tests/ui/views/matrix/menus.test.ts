// The menus of a matrix as the user reads them on the Tracker pack: the
// entries of the rules (domain/matrix/menus), labelled with the words of the
// pack, greyed with their reason.
import { describe, expect, it } from 'vitest';
import type { Ctx } from '../../../../src/application/commands';
import { MATRIX_TEXTS } from '../../../../src/application/matrix/texts';
import { PLANNING_TEXTS } from '../../../../src/application/planning/texts';
import { readMatrixOptions, sheetMenu } from '../../../../src/domain/matrix/options';
import { recordTitle, refTitle } from '../../../../src/domain/records';
import { trackerPack } from '../../../../src/packs/tracker';
import { fillTemplate } from '../../../../src/domain/util/text';
import { labels } from '../../../../src/packs/tracker/labels';
import type { App } from '../../../../src/ui/shell/app-model';
import { fixedId, subId, typeId } from '../../../../src/ui/views/matrix/columns';
import { cellMenu, cellScope, headerMenu, MX, nounsOf, packMenu } from '../../../../src/ui/views/matrix/menus';
import { planningCommands } from '../../../../src/ui/views/planning/commands';
import { matrixFixture } from '../../../application/matrix/support';

const texts: Record<string, string> = { ...MATRIX_TEXTS.en, ...labels };
const app = { t: (key: string, params?: Record<string, unknown>) => fillTemplate(texts[key] ?? key, params) } as unknown as App;
const read = (items: ReturnType<typeof cellMenu>): string[] =>
  items.map((item) => (item.kind === 'separator' ? '-' : `${item.label}${item.enabled ? '' : ` [${item.reason ?? 'off'}]`}`));

describe('menus of a matrix (Tracker pack)', () => {
  it('F-SMX-31, R-SMX-86, C-SMX-72 the menu of a cell: what the cell holds decides the entries; they carry the nouns of the pack', async () => {
    const fx = await matrixFixture();
    const type = fx.typeId('NRE');
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: type }, value: '2027-03-15' }]);
    const model = fx.model('line');
    expect(nounsOf(model)).toMatchObject({ line: 'PN Level' });
    expect(read(cellMenu(app, model, { kind: 'item', rowId: fx.x1.id, typeId: type }, false))).toEqual(['Edit Activity…', 'Close Activity', 'Edit PN Level…', '-', 'Delete', 'Mass Update…']);
    // F-SCH-10: a closed activity has nothing to close.
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: fx.typeId('DVP Approval') }, value: 'Completed' }]);
    expect(read(cellMenu(app, fx.model('line'), { kind: 'item', rowId: fx.x1.id, typeId: fx.typeId('DVP Approval') }, false))).toEqual(['Edit Activity…', 'Edit PN Level…', '-', 'Delete', 'Mass Update…']);
    expect(read(cellMenu(app, model, { kind: 'item', rowId: fx.x2.id, typeId: type }, false))).toEqual(['Create Activity Here…', 'Edit PN Level…', '-', 'Delete', 'Mass Update…']);
    expect(read(cellMenu(app, model, { kind: 'fixed', rowId: fx.x1.id, code: 'T.NNPO' }, false))[0]).toBe('Edit PN Level…');
    expect(cellMenu(app, model, { kind: 'item', rowId: fx.x1.id, typeId: type }, false).every((item) => item.kind === 'separator' || item.id.startsWith(MX))).toBe(true);
  });

  it('F-SMX-40 read-only: the entries that write are greyed, the forms stay reachable', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    const items = cellMenu(app, model, { kind: 'item', rowId: fx.x1.id, typeId: fx.typeId('NRE') }, true);
    const off = items.filter((item) => item.kind === 'command' && !item.enabled).map((item) => (item.kind === 'command' ? item.label : ''));
    expect(off).toEqual(expect.arrayContaining(['Delete', 'Mass Update…']));
  });

  it('F-SMX-32, F-SMX-33, F-SMX-34, R-SMX-88, C-SMX-73 the menu of a header: a fixed column, a type, a task column; greyed with the sentence of the original', async () => {
    const fx = await matrixFixture();
    const type = fx.typeId('NRE');
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: type }, value: '2027-03-15' }]);
    const model = fx.model('line');
    const context = { model, hiddenStages: [], activeRowId: fx.x1.id, readOnly: false };
    expect(read(headerMenu(app, fixedId('T.NNPO'), { kind: 'fixed', rowId: fx.x1.id, code: 'T.NNPO' }, context))).toEqual(['Hide This Column', 'Choose Columns…', '-', 'Change Color…']);
    // A key column is never hidden.
    expect(read(headerMenu(app, fixedId('PN'), { kind: 'fixed', rowId: fx.x1.id, code: 'PN' }, context))).not.toContain('Hide This Column');
    const onType = read(headerMenu(app, typeId(type), { kind: 'item', rowId: fx.x1.id, typeId: type }, context));
    expect(onType).toEqual(expect.arrayContaining(['Choose Columns…', 'Add Activity…', 'Add Task…', 'Change Stage…', 'Change Color…', 'Hide Stage']));
    // No row known: the entries that need one say so.
    const noRow = read(headerMenu(app, typeId(type), { kind: 'item', rowId: '', typeId: type }, { ...context, activeRowId: null }));
    expect(noRow).toContain('Add Task… [Select a cell on a row that holds this activity first, then right-click the header again.]');
    expect(read(headerMenu(app, subId(type, 'PO'), { kind: 'sub', rowId: fx.x1.id, typeId: type, title: 'PO' }, context))).toEqual(expect.arrayContaining(['Add Task…']));
    // A hidden stage is offered back by its name.
    const stage = model.stages[0]!;
    expect(read(headerMenu(app, typeId(type), { kind: 'item', rowId: fx.x1.id, typeId: type }, { ...context, hiddenStages: [stage.id] }))).toEqual(expect.arrayContaining([`Show Stage: ${stage.name}`, 'Show All Stages']));
  });

  it('R-SMX-86, F-PLN-01, F-PLN-04, F-SCH-20, F-SCH-21, R-SCH-106, C-SCH-46 the item of a cell is what the commands of the other features act upon: Update Line and Update All, from the selected, first or last date, are offered on the Schedule; From Selected Date needs the cell of an activity', async () => {
    const fx = await matrixFixture();
    const type = fx.typeId('NRE');
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: type }, value: '2027-03-15' }]);
    const model = fx.model('line');
    const held = model.item(fx.x1.id, type)!;
    const onItem = cellScope(model, { kind: 'item', rowId: fx.x1.id, typeId: type }, fx.x1.id);
    expect(onItem).toEqual({ project: fx.project.id, selection: { entity: 'activity', ids: [held.id] } });
    // A task cell, an empty cell, a fixed column and no row select nothing (Sch_DatesCalc: refused outside an activity cell).
    expect(cellScope(model, { kind: 'sub', rowId: fx.x1.id, typeId: type, title: 'PO' }, fx.x1.id)).toEqual({ project: fx.project.id });
    expect(cellScope(model, { kind: 'item', rowId: fx.x2.id, typeId: type }, fx.x2.id)).toEqual({ project: fx.project.id });
    expect(cellScope(model, { kind: 'fixed', rowId: fx.x1.id, code: 'PN' }, fx.x1.id)).toEqual({ project: fx.project.id });
    expect(cellScope(model, undefined, null)).toEqual({});
    // On the sheet of the projects the row is the project.
    expect(cellScope(fx.model('project'), undefined, fx.project.id)).toEqual({ project: fx.project.id });

    // The commands of the planning, judged as the menu judges them.
    const planTexts: Record<string, string> = { ...PLANNING_TEXTS.en, ...trackerPack.labels };
    const host = { ws: fx.ws, t: (key: string, params?: Record<string, unknown>) => fillTemplate(planTexts[key] ?? key, params), currentProject: () => undefined } as unknown as App;
    const commands = planningCommands(host);
    const judge = (id: string, scope: Partial<Ctx>): true | string => commands.find((command) => command.id === id)!.enabled!({ ...scope } as Ctx);
    expect(judge('planning.line.selected', onItem)).toBe(true);
    expect(judge('planning.all.selected', onItem)).toBe(true);
    expect(judge('planning.line.selected', cellScope(model, { kind: 'item', rowId: fx.x2.id, typeId: type }, fx.x2.id))).toBe('Select the cell of an activity first.');
    expect(judge('planning.line.first', cellScope(model, { kind: 'fixed', rowId: fx.x1.id, code: 'PN' }, fx.x1.id))).toBe(true);
    // The captions of the Tracker (Smx_MenuSpec "Dates>Update Line|From Selected Date...", Bsl_Ribbon).
    const label = (id: string): string => { const found = commands.find((command) => command.id === id)!.label; return typeof found === 'function' ? found({} as Ctx) : found; };
    expect(label('planning.line.selected')).toBe('Update Line > From Selected Date...');
    expect(label('planning.all.last')).toBe('Update All > From Last Date...');
    // C-SCH-46: three modes, two scopes; the Tracker offers no other.
    expect(commands.filter((command) => /^planning\.(line|all)\./.test(command.id) && !command.hidden).map((command) => command.id).sort())
      .toEqual(['planning.all.first', 'planning.all.last', 'planning.all.selected', 'planning.line.first', 'planning.line.last', 'planning.line.selected']);
    expect(label('planning.baseline.take')).toBe('Take Schedule Baseline...');
    expect(label('planning.baseline.list')).toBe('Schedule Baselines...');
  });

  it('R-SMX-86, C-SMX-72 the lines a pack adds to the menu of a cell are configuration: read from the options, asked to the registry with the item of the cell', async () => {
    const fx = await matrixFixture();
    const model = fx.model('line');
    // The Tracker names the dependencies, the six calculations and the baselines; a pack that says nothing adds nothing.
    expect(model.ctx.options.menu).toEqual(expect.arrayContaining(['work.predecessors', 'planning.line.selected', 'planning.all.last', 'planning.baseline.take', 'core.undo']));
    expect(readMatrixOptions({ sheets: [{ id: 's', level: 'l' }] })!.menu).toEqual([]);
    expect(readMatrixOptions({ sheets: [{ id: 's', level: 'l' }], menu: ['a.b', '', 7, '-'] })!.menu).toEqual(['a.b', '-']);
    const asked: unknown[] = [];
    const recorder = { menu: (ids: readonly string[], extra?: Partial<Ctx>) => { asked.push([ids, extra]); return []; } } as unknown as App;
    const scope = { project: fx.project.id, selection: { entity: 'activity', ids: ['A1'] } };
    packMenu(recorder, model, scope);
    // The entries of the sheet: those it never offers aside (Smx_MenuSpec: flags X:PART and X:PROJECT).
    expect(asked).toEqual([[sheetMenu(model.ctx.options, model.ctx.sheet), scope]]);
  });

  it('R-SMX-86, F-SCH-35 (Smx_MenuSpec) Add Parts Activities... is offered on the PN Levels, Add Project Activity... on the projects - each only there; what concerns a PN Level is not offered on a project', async () => {
    const fx = await matrixFixture();
    const offered = (sheet: 'line' | 'project'): string[] => { const { ctx } = fx.model(sheet); return sheetMenu(ctx.options, ctx.sheet); };
    const [line, project] = [offered('line'), offered('project')];
    expect([line.includes('matrix.batch'), line.includes('work.addRootItem')]).toEqual([true, false]);
    expect([project.includes('matrix.batch'), project.includes('work.addRootItem'), project.includes('window.suppliers'), project.includes('work.subset')]).toEqual([false, true, false, false]);
    expect(['work.predecessors', 'budget.open', 'planning.line.first'].every((id) => line.includes(id) && project.includes(id))).toBe(true);
    expect([trackerPack.labels['matrix.batch.open'], trackerPack.labels['work.subset']]).toEqual(['Add Parts Activities...', 'Set type...']);
    // A sheet that names nothing offers the whole menu.
    const plain = readMatrixOptions({ sheets: [{ id: 's', level: 'l' }], menu: ['a.b', '-', 'c.d'] })!;
    expect(sheetMenu(plain, plain.sheets[0]!)).toEqual(['a.b', '-', 'c.d']);
  });

  it('R-SCH-78 a task cell is not its activity: an activity gesture that would run on the activity cell is refused there with the sentence of the original', async () => {
    const fx = await matrixFixture();
    const type = fx.typeId('NRE');
    fx.type('line', 'dates', [{ target: { kind: 'item', rowId: fx.x1.id, typeId: type }, value: '2027-03-15' }]);
    const model = fx.model('line');
    const held = model.item(fx.x1.id, type)!;
    // A registry of two commands: one needs the selected activity, one needs nothing.
    const host = {
      t: app.t,
      menu: (_ids: readonly string[], extra?: Partial<Ctx>) => [
        { kind: 'command' as const, id: 'needs.activity', label: 'Dependencies...', enabled: (extra?.selection?.ids.length ?? 0) > 0, reason: 'Select the cell of an activity first.' },
        { kind: 'command' as const, id: 'needs.nothing', label: 'Undo', enabled: true },
        { kind: 'command' as const, id: 'never', label: 'Off', enabled: false, reason: 'Read-only.' },
      ],
    } as unknown as App;
    const taskCell = { kind: 'sub' as const, rowId: fx.x1.id, typeId: type, title: 'PO' };
    // The cell designates "the activity of this type on this line" (the first living one), and a task cell selects nothing.
    expect(cellScope(model, { kind: 'item', rowId: fx.x1.id, typeId: type }, fx.x1.id).selection).toEqual({ entity: 'activity', ids: [held.id] });
    expect(cellScope(model, taskCell, fx.x1.id).selection).toBeUndefined();
    expect(read(packMenu(host, model, cellScope(model, taskCell, fx.x1.id), taskCell)))
      .toEqual(['Dependencies... [The selected activity cell could not be resolved.]', 'Undo', 'Off [Read-only.]']);
    // A task cell of a line without the activity, and an empty activity cell, keep the reason of the command.
    const empty = { kind: 'sub' as const, rowId: fx.x2.id, typeId: type, title: 'PO' };
    expect(read(packMenu(host, model, cellScope(model, empty, fx.x2.id), empty))[0]).toBe('Dependencies... [Select the cell of an activity first.]');
    const itemCell = { kind: 'item' as const, rowId: fx.x1.id, typeId: type };
    expect(read(packMenu(host, model, cellScope(model, itemCell, fx.x1.id), itemCell))[0]).toBe('Dependencies...');
  });

  it('C-SMX-02 a PN Level is named by the number of its part wherever a record is named (message, form, search): the copied column is read through, never the id', async () => {
    const fx = await matrixFixture();
    const def = fx.ws.store.entityDef('transition')!;
    // The stored record holds no copy of the number: without a reader only the id is left.
    expect(recordTitle(def, fx.x1)).toBe(fx.x1.id);
    expect(recordTitle(def, fx.x1, fx.ws.store)).toBe('0332417130');
    expect(refTitle(fx.ws.store, 'transition', fx.x2.id)).toBe('0332417131');
  });
});
