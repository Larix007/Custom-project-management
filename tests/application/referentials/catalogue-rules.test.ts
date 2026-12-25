// Rules of inventory 09 the referential screens share with other slices: the
// comparison keys and the numbers read from a cell, the delivered list put
// back, the level of a type and its name, the lock of the budget currency.
// Oracles of Tst_Text, Tst_LevelConvert and Tst_Stages, with their values.
import { describe, expect, it } from 'vitest';
import { saveEntry } from '../../../src/application/budget/entries';
import { createRecord, updateRecord } from '../../../src/application/records/actions';
import { canRestoreDelivered, restoreDelivered } from '../../../src/application/referentials/defaults';
import { changeTypeLevel, levelImpact } from '../../../src/application/work/level-change';
import { effective } from '../../../src/domain/data/effective';
import { displayOrder, orderBySort } from '../../../src/domain/records/listing';
import { isAmbiguousNumber, parseNumber, parseNumberInput } from '../../../src/domain/util/numbers';
import { listKey, normalizeCode, normalizeKey, parseBool } from '../../../src/domain/util/text';
import { sameNumber } from '../../../src/domain/work/keys';
import { budgetFixture, M } from '../budget/support';
import { trackerFixture } from '../work/support';

describe('texts and numbers read from a cell (R-CFG-01, R-CFG-02)', () => {
  it('compares codes without spaces, list values without dashes, numbers without leading zeros (R-CFG-01)', () => {
    expect([normalizeCode(' p - 100 '), normalizeKey('  Project  name '), listKey('md cram'), listKey('MD-CRAM'), listKey('Mid_Track')]).toEqual(['P-100', 'PROJECT  NAME', 'MDCRAM', 'MDCRAM', 'MIDTRACK']);
    expect([sameNumber('0012345', '12345'), sameNumber('12345', '0012345'), sameNumber('A001', 'A1'), sameNumber('', '0')]).toEqual([true, true, false, false]);
    // An empty or unknown cell gives the default: an empty Is Active is active.
    expect([parseBool('', true), parseBool('maybe', true), parseBool('', false), parseBool('Oui'), parseBool('Faux', true)]).toEqual([true, true, false, true, false]);
  });

  it('reads a point or a comma, thousands, and never guesses "12,000" (R-CFG-02)', () => {
    expect([parseNumber('1500.5'), parseNumber('1500,5'), parseNumber('1,234,567.89'), parseNumber('12,000')]).toEqual([1500.5, 1500.5, 1234567.89, null]);
    expect(isAmbiguousNumber('12,000')).toBe(true);
    expect(parseNumberInput('12,000')).toEqual({ ok: false, reason: 'ambiguous' });
    const typed = (text: string): number | null => { const read = parseNumberInput(text); return read.ok ? read.value : null; };
    expect([typed('$1 500,00'), typed('1\u00a0500.00'), typed('1\u202f250 $'), typed('-$75')]).toEqual([1500, 1500, 1250, -75]);
    expect(parseNumberInput('15 00')).toMatchObject({ ok: false });
  });
});

describe('Restore Default Stages (F-CFG-16)', () => {
  it('puts the five delivered stages back in one gesture: added ones go, a type that named one is left without a stage (F-CFG-16)', async () => {
    const { ws, partTypes } = await trackerFixture();
    expect([canRestoreDelivered(ws, 'stage'), canRestoreDelivered(ws, 'role')]).toEqual([true, false]);
    const added = createRecord(ws.store, 'stage', { name: 'Ramp-up', color: '#112233' });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(updateRecord(ws.store, 'activityType', partTypes[0]!.id, { stage: added.value.id }).ok).toBe(true);
    expect(updateRecord(ws.store, 'stage', 'S01', { name: 'Strategy', color: '#000000' }).ok).toBe(true);
    const kept = ws.store.table('activityType').get(partTypes[1]!.id)!.stage;
    const before = ws.store.undoStack().length;
    const done = restoreDelivered(ws, 'stage');
    expect(done.ok && done.value).toEqual({ restored: 5, removed: 1 });
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(ws.store.table('stage').all().map((row) => [row.id, row.name, row.color]).sort()).toEqual([
      ['S01', 'Sourcing Strategy', '#1f2a44'], ['S02', 'Project Launch', '#22a7d6'], ['S04', 'Development', '#f2c500'],
      ['S05', 'Substantiation', '#9b3f73'], ['S06', 'Project Take over', '#3dbf9a'],
    ]);
    // The types keep the stage they name; the one whose stage went has none.
    expect(ws.store.table('activityType').get(partTypes[0]!.id)!.stage ?? null).toBeNull();
    expect(ws.store.table('activityType').get(partTypes[1]!.id)!.stage).toBe(kept);
    ws.store.undo();
    expect(ws.store.table('stage').get(added.value.id)?.name).toBe('Ramp-up');
    expect(ws.store.table('stage').get('S01')!.name).toBe('Strategy');
    expect(restoreDelivered(ws, 'role').ok).toBe(false);
  });
});

describe('the level and the name of a type (F-CFG-14, R-CFG-20, R-CFG-24, R-CFG-25, R-CFG-26)', () => {
  it('merges the PN Level activities of a type into one project activity: status, latest date, summed cost, one undo (F-CFG-14, R-CFG-24)', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    const a1 = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10', comments: 'Waiting', forecastedTotalCost: 1000 });
    const a2 = f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-25', status: 'IN PROGRESS', forecastedTotalCost: 500 });
    const impact = levelImpact(f.services, type.id, 'PROJECT');
    expect(impact.ok && [impact.value.merge, impact.value.itemCount, impact.value.choices]).toEqual([true, 2, ['convert', 'delete']]);
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created, result.value.refused]).toEqual([2, 1, []]);
    const living = f.ws.store.table('activity').all().filter((rec) => !rec._deletedOn);
    expect(living.map((rec) => [rec.transition ?? null, rec.status, rec.forecastedCompletionDate, rec.forecastedTotalCost])).toEqual([[null, 'IN PROGRESS', '2027-03-25', 1500]]);
    // R-CFG-26: the new activity says the past stays on the old ones.
    expect(String(living[0]!.comments)).toContain('their past (actual 0.00, baseline 0.00) stays on them.');
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.ws.store.table('activity').all().filter((rec) => !rec._deletedOn).map((rec) => rec.id).sort()).toEqual([a1.id, a2.id].sort());
  });

  it('splits the project activity of a type over the open PN Levels, the cost in equal parts to the cent (R-CFG-25, R-CFG-26)', async () => {
    const f = await trackerFixture();
    const type = f.projectTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    f.activity({ type: type.id, forecastedCompletionDate: '2027-04-10', status: 'IN PROGRESS', forecastedTotalCost: 1001 });
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created]).toEqual([1, 2]);
    const copies = f.ws.store.table('activity').all().filter((rec) => !rec._deletedOn);
    expect(copies.map((rec) => [rec.transition, rec.status, rec.forecastedTotalCost])).toEqual([[f.x1.id, 'IN PROGRESS', 500], [f.x2.id, 'IN PROGRESS', 501]]);
  });

  it('renames a type everywhere at once: the activities name it by its id, two can never collide (R-CFG-20)', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    const item = f.activity({ transition: f.x1.id, type: type.id });
    expect(updateRecord(f.ws.store, 'activityType', type.id, { name: 'Renamed step' }).ok).toBe(true);
    expect(f.ws.store.table('activity').get(item.id)!.type).toBe(type.id);
    expect(effective(f.ws.store, f.ws.settings, 'activity', f.ws.store.table('activity').get(item.id)!, 'typeName') ?? f.ws.store.table('activityType').get(type.id)!.name).toBe('Renamed step');
    // The name of another type is refused: the catalogue keeps one type per name.
    expect(updateRecord(f.ws.store, 'activityType', type.id, { name: String(f.partTypes[1]!.name) }).ok).toBe(false);
  });
});

describe('the budget currency of a project (R-CFG-05)', () => {
  it('cannot change once the project has budget entries, with the sentence of the Tracker (R-CFG-05)', async () => {
    const f = await budgetFixture();
    f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedTotalCost: 100 });
    expect(updateRecord(f.ws.store, 'project', f.project.id, { budgetCurrency: 'CAD' }).ok).toBe(true);
    f.ws.store.undo();
    saveEntry(f.services, f.step(M(2026, 12), 10), { label: 'Budget Entry' });
    const locked = updateRecord(f.ws.store, 'project', f.project.id, { budgetCurrency: 'CAD' });
    expect(!locked.ok && locked.refusal.message).toBe('Validation failed: the budget currency of project P-100 cannot change from USD to CAD: the project already has 1 budget entry in USD, and the tracker converts nothing.');
  });
});

describe('the items of a Phase Template (F-CFG-21, R-CFG-31)', () => {
  it('a new item goes last in its template and follows the current defaults of its type while its own values are empty (R-CFG-31)', async () => {
    const f = await trackerFixture();
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: 'Order|Receive', defaultLeadTime: 12 }));
    const template = f.ws.store.table('phaseTemplate').all()[0]!;
    const highest = Math.max(...f.ws.store.table('phaseTemplateItem').all().filter((item) => item.template === template.id).map((item) => Number(item.sortOrder) || 0));
    const other = createRecord(f.ws.store, 'phaseTemplate', { name: 'Short path' });
    expect(other.ok).toBe(true);
    if (!other.ok) return;
    const made = createRecord(f.ws.store, 'phaseTemplateItem', { template: template.id, type: type.id, substantiationTypes: ['REJECT'] });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.value.sortOrder).toBe(highest + 10);
    expect(String(made.value.id).startsWith(`${template.id}-`)).toBe(true);
    const read = (key: string): unknown => effective(f.ws.store, f.ws.settings, 'phaseTemplateItem', f.ws.store.table('phaseTemplateItem').get(made.value.id)!, key);
    expect([made.value.taskTitles ?? null, made.value.leadTime ?? null, read('taskTitles'), read('leadTime')]).toEqual([null, null, 'Order|Receive', 12]);
    // The order is counted in the template: the first item of another one starts at 10.
    const first = createRecord(f.ws.store, 'phaseTemplateItem', { template: other.value.id, type: type.id });
    expect(first.ok && first.value.sortOrder).toBe(10);
    // Lead Time: a whole number of days, 0 or more, or empty.
    expect(updateRecord(f.ws.store, 'phaseTemplateItem', made.value.id, { leadTime: -3 }).ok).toBe(false);
    expect(updateRecord(f.ws.store, 'phaseTemplateItem', made.value.id, { leadTime: 0 }).ok).toBe(true);
  });

  it('R-CFG-31 (Ref_PhaseItems.ItemRows): the items are shown by the rank of the stage of their type, then by Sort Order; a type without stage comes last', async () => {
    const f = await trackerFixture();
    const store = f.ws.store;
    const stages = orderBySort(store.table('stage').all(), 'sortOrder');
    const types = store.table('activityType').all();
    const ofStage = (stage: string) => types.find((type) => type.stage === stage)!;
    const late = ofStage(stages.at(-1)!.id);
    const early = ofStage(stages[0]!.id);
    const template = createRecord(store, 'phaseTemplate', { name: 'Ordered' });
    if (!template.ok) throw new Error(template.refusal.message);
    const none = createRecord(store, 'activityType', { name: 'No stage at all', code: 'NO_STAGE_AT_ALL', level: late.level });
    if (!none.ok) throw new Error(none.refusal.message);
    // Typed in this order: no stage (10), the last stage (20), the first stage (30), the last stage again (40).
    const made = [none.value, late, early].map((type) => createRecord(store, 'phaseTemplateItem', { template: template.value.id, type: type.id }));
    expect(made.every((item) => item.ok)).toBe(true);
    const def = store.entityDef('phaseTemplateItem')!;
    const items = store.table('phaseTemplateItem').find('template', template.value.id);
    expect(items.map((item) => item.sortOrder)).toEqual([10, 20, 30]);
    expect(displayOrder(store, def, items).map((item) => item.type)).toEqual([early.id, late.id, none.value.id]);
    // The manual order is left alone: an entity that asks for no rank keeps it.
    expect(displayOrder(store, { ...def, options: { ...def.options, rankBy: undefined } }, items).map((item) => item.sortOrder)).toEqual([10, 20, 30]);
    // Inside a stage, the Sort Order decides.
    const second = ofStage(stages[0]!.id);
    const twin = types.find((type) => type.stage === stages[0]!.id && type.id !== second.id);
    if (twin) {
      const more = createRecord(store, 'phaseTemplateItem', { template: template.value.id, type: twin.id });
      expect(more.ok).toBe(true);
      expect(displayOrder(store, def, store.table('phaseTemplateItem').find('template', template.value.id)).map((item) => item.type)).toEqual([early.id, twin.id, late.id, none.value.id]);
    }
  });
});
