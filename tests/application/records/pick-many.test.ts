// F-CFG-21 (Ref_PhaseItems.AddActivities, PickRows, AskSubstTypes; Dom_Phases.TypeOpenToAdd, HeldSubstTypes):
// "Add Activities" of a Phase Template is the generic "pick many into a working copy" window. The candidates
// are the active types still open to the template; each pick joins a working copy checked by the rules of the
// store; a type already there for some Substantiation Types asks its own; all is written as ONE gesture.
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { createRecord } from '../../../src/application/records/actions';
import { addPicks, checkPick, keepPick, startPicking, type PickSession } from '../../../src/application/records/pick-many';
import type { EntityDef } from '../../../src/domain/model/schema';
import { heldValues, isClosedPick, needsReservation, orderBySort, pickCandidates, pickManyOf, pickText, pickValues, startCopy, type PickManySpec } from '../../../src/domain/records';
import { trackerFixture } from '../work/support';

async function world() {
  const f = await trackerFixture();
  const store = f.ws.store;
  const def = store.entityDef('phaseTemplateItem')!;
  const spec = pickManyOf(def)!;
  const template = createRecord(store, 'phaseTemplate', { name: 'Short path' });
  if (!template.ok) throw new Error(template.refusal.message);
  const pnTypes = f.partTypes;
  const projectType = store.table('activityType').all().find((type) => type.level === 'PROJECT')!;
  const text = (refusal: Parameters<typeof refusalText>[1]): string => refusalText(f.ws.i18n, refusal);
  const items = () => store.table('phaseTemplateItem').find('template', template.value.id);
  return { f, store, def, spec, template: template.value, pnTypes, projectType, text, items };
}
const kept = (step: ReturnType<typeof keepPick>): PickSession => { if (step.kind !== 'kept') throw new Error(`not kept: ${JSON.stringify(step)}`); return step.session; };

describe('pick many into a working copy: the spec an entity gives (F-CFG-21)', () => {
  it('F-CFG-21 the Tracker pack describes Add Activities on the items of a Phase Template, in the words of Ref_PhaseItems; an entity without the option has no window', async () => {
    const { store, spec } = await world();
    expect(spec).toMatchObject({ field: 'type', within: 'template', columns: ['stage', 'name', 'id', 'level'], rankBy: ['stage'], reserve: 'substantiationTypes' });
    expect(spec.texts).toMatchObject({
      title: 'Add Activities', action: 'Add Selected', reserveColumn: 'In The Template For', reserveTitle: 'New Activity For Substantiation Types',
      reservePrompt: 'Substantiation Types of the new activity (e.g. CRAM; MD-CRAM)',
    });
    expect(pickText(spec, 'note', '', { parent: 'eSync' })).toBe(
      "The active types of the catalogue not yet in 'eSync', by phase; and the PN Level types whose activities there are all reserved to Substantiation Types: the new one gets its own.",
    );
    expect(pickText(spec, 'reserveHeld', '', { label: 'Side By Side (SUBSTANTIATION_SXS)', held: 'CRAM; MD-CRAM' })).toBe('Side By Side (SUBSTANTIATION_SXS) is already in the template for: CRAM; MD-CRAM.');
    expect(pickText(spec, 'reserveRequired', '', { pick: 'SUBSTANTIATION_SXS' })).toBe('Give the Substantiation Types of the new activity: SUBSTANTIATION_SXS is already in the template for the others.');
    expect(pickText(spec, 'reserveNote', '', { values: 'CRAM, MD-CRAM, QS' })).toBe('Values of the list (Setup > Referentials > Value Lists...): CRAM, MD-CRAM, QS. They must not overlap those already in the template.');
    expect([pickText(spec, 'addedOne', ''), pickText(spec, 'addedMany', '', { count: 3 })]).toEqual(['1 activity added to the template.', '3 activities added to the template.']);
    // The words of the engine when the pack gives none; a hole nobody fills stays as written.
    expect(pickText({ ...spec, texts: {} }, 'title', 'Add {items}', { items: 'tasks' })).toBe('Add tasks');
    expect(pickManyOf(store.entityDef('phaseTemplate'))).toBeUndefined();
    // An option that names fields the entity does not have describes no window.
    const def = store.entityDef('phaseTemplateItem')!;
    const broken: EntityDef = { ...def, options: { ...def.options, pickMany: { field: 'nope', within: 'template', columns: [] } } };
    expect(pickManyOf(broken)).toBeUndefined();
    expect(pickManyOf({ ...def, options: { ...def.options, pickMany: { field: 'type', within: 'template', columns: ['name'], reserve: 'nope' } } })?.reserve).toBeUndefined();
  });

  it('F-CFG-21 the candidates: the active types not yet in the template, by phase then catalogue order; one there for all is closed, one there for some values is offered with what is held', async () => {
    const { store, def, spec, template, pnTypes } = await world();
    const stages = orderBySort(store.table('stage').all(), 'sortOrder').map((stage) => stage.id);
    const active = store.table('activityType').all().filter((type) => type.isActive !== false);
    const empty = pickCandidates(store, def, spec, startCopy(store, def, spec, template.id));
    // A new template: every active type, phase after phase (a type without stage last), the catalogue order kept inside a phase.
    expect(empty).toHaveLength(active.length);
    const rank = (id: string): number => { const stage = String(store.table('activityType').get(id)!.stage ?? ''); const at = stages.indexOf(stage); return at < 0 ? stages.length : at; };
    const ranks = empty.map((candidate) => rank(candidate.id));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    const first = stages[0]!;
    const inFirst = empty.filter((candidate) => candidate.rec.stage === first).map((candidate) => Number(candidate.rec.sortOrder));
    expect(inFirst).toEqual([...inFirst].sort((a, b) => a - b));
    expect(empty[0]!.label).toBe(`${String(empty[0]!.rec.name)} (${empty[0]!.id})`);
    expect(empty.every((candidate) => candidate.held === '')).toBe(true);

    // One type for all, one for two Substantiation Types, one made inactive.
    const [forAll, reserved, inactive] = pnTypes;
    expect(createRecord(store, 'phaseTemplateItem', { template: template.id, type: forAll!.id }).ok).toBe(true);
    expect(createRecord(store, 'phaseTemplateItem', { template: template.id, type: reserved!.id, substantiationTypes: ['CRAM', 'MD-CRAM'] }).ok).toBe(true);
    store.tx({ label: 'off' }, (w) => { w.update('activityType', inactive!.id, { isActive: false }); });
    const copy = startCopy(store, def, spec, template.id);
    const now = pickCandidates(store, def, spec, copy);
    expect(now.map((candidate) => candidate.id)).not.toContain(forAll!.id);
    expect(now.map((candidate) => candidate.id)).not.toContain(inactive!.id);
    expect(now.find((candidate) => candidate.id === reserved!.id)?.held).toBe('CRAM; MD-CRAM');
    expect([isClosedPick(copy, spec, forAll!.id), isClosedPick(copy, spec, reserved!.id), needsReservation(copy, spec, reserved!.id), needsReservation(copy, spec, forAll!.id)]).toEqual([true, false, true, false]);
    expect(heldValues(copy, spec, reserved!.id.toLowerCase())).toEqual(['CRAM', 'MD-CRAM']);
    // Without a reservation field, a candidate already there is closed whatever it holds.
    const plain: PickManySpec = { field: spec.field, within: spec.within, columns: spec.columns };
    expect([isClosedPick(copy, plain, reserved!.id), heldValues(copy, plain, reserved!.id)]).toEqual([true, []]);
    expect(pickValues(spec, 'T', 'X', '')).toEqual({ template: 'T', type: 'X' });
    expect(pickValues(spec, 'T', 'X', 'QS; cram')).toEqual({ template: 'T', type: 'X', substantiationTypes: ['QS', 'cram'] });
  });
});

describe('pick many into a working copy: the picks (F-CFG-21)', () => {
  it('F-CFG-21 several types are added at once, each with the defaults of its type, as ONE history entry that one undo takes back', async () => {
    const { store, def, spec, template, pnTypes, projectType, items } = await world();
    let session = startPicking(store, def, spec, template.id);
    const depth = store.undoStack().length;
    for (const type of [pnTypes[0]!, projectType, pnTypes[1]!]) session = kept(keepPick(store, def, spec, session, type.id));
    // Nothing is written while the copy is built: no record, no history entry.
    expect(items()).toEqual([]);
    expect(store.undoStack().length).toBe(depth);
    expect(session.kept).toHaveLength(3);
    const outcome = addPicks(store, 'phaseTemplateItem', session.kept, { label: 'Add Activities' });
    expect([outcome.created.length, outcome.refused]).toEqual([3, []]);
    expect(store.undoStack().length).toBe(depth + 1);
    expect(store.undoStack().at(-1)?.label).toBe('Add Activities');
    // In the order picked, placed after one another (R-CFG-31), every own value empty: the defaults of the type are followed.
    expect(items().map((item) => [item.type, item.sortOrder, item.leadTime ?? null, item.taskTitles ?? null])).toEqual([
      [pnTypes[0]!.id, 10, null, null], [projectType.id, 20, null, null], [pnTypes[1]!.id, 30, null, null],
    ]);
    store.undo();
    expect(items()).toEqual([]);
  });

  it('F-CFG-21 the working copy sees the earlier picks: the same type twice is closed the second time; a type there for some values asks its own, refused while they overlap', async () => {
    const { store, def, spec, template, pnTypes, text, items } = await world();
    const type = pnTypes[0]!;
    expect(createRecord(store, 'phaseTemplateItem', { template: template.id, type: type.id, substantiationTypes: ['CRAM', 'MD-CRAM'] }).ok).toBe(true);
    let session = startPicking(store, def, spec, template.id);
    // Already there for CRAM; MD-CRAM: its own Substantiation Types are asked (AskSubstTypes).
    expect(keepPick(store, def, spec, session, type.id)).toEqual({ kind: 'ask', held: 'CRAM; MD-CRAM' });
    expect(keepPick(store, def, spec, session, type.id, '  ')).toEqual({ kind: 'ask', held: 'CRAM; MD-CRAM' });
    // Overlapping values are refused in the words of the store rule (Dom_Phases.AddTypeProblem), an unknown value too.
    const overlap = keepPick(store, def, spec, session, type.id, 'QS; cram');
    expect(overlap.kind === 'refused' && text(overlap.refusal)).toContain('CRAM; MD-CRAM');
    expect(keepPick(store, def, spec, session, type.id, 'NOPE').kind).toBe('refused');
    session = kept(keepPick(store, def, spec, session, type.id, 'QS'));
    // The copy now holds QS as well: a third element of the type must avoid the three.
    expect(keepPick(store, def, spec, session, type.id)).toEqual({ kind: 'ask', held: 'CRAM; MD-CRAM; QS' });
    expect(keepPick(store, def, spec, session, type.id, 'qs').kind).toBe('refused');
    // Another type, picked twice in the same gesture: for all the first time, closed the second.
    const other = pnTypes[1]!;
    session = kept(keepPick(store, def, spec, session, other.id));
    expect(keepPick(store, def, spec, session, other.id)).toEqual({ kind: 'closed' });
    // The checks wrote nothing; the save writes the two picks, the reservation in the spelling of the list.
    expect(items()).toHaveLength(1);
    const outcome = addPicks(store, 'phaseTemplateItem', session.kept, { label: 'Add Activities' });
    expect(outcome.created).toHaveLength(2);
    expect(items().map((item) => [item.type, item.substantiationTypes ?? []])).toEqual([[type.id, ['CRAM', 'MD-CRAM']], [type.id, ['QS']], [other.id, []]]);
  });

  it('F-CFG-21 a check is taken back whatever it says: the refusal is the one of the save, nothing stays written, the history does not move', async () => {
    const { store, template, projectType, text, items } = await world();
    const depth = store.undoStack().length;
    const version = store.table('phaseTemplate').get(template.id)!._v;
    expect(checkPick(store, 'phaseTemplateItem', [], { template: template.id, type: projectType.id })).toBeNull();
    // A project-level type takes no Substantiation Types (R-SCH-65): refused as the form would refuse it.
    const refusal = checkPick(store, 'phaseTemplateItem', [], { template: template.id, type: projectType.id, substantiationTypes: 'CRAM' });
    expect(refusal).not.toBeNull();
    const saved = createRecord(store, 'phaseTemplateItem', { template: template.id, type: projectType.id, substantiationTypes: 'CRAM' });
    expect(saved.ok).toBe(false);
    expect(!saved.ok && text(saved.refusal)).toBe(text(refusal!));
    // The picks kept before are part of the check: the same type again, for all, is refused by the rule of the store.
    expect(checkPick(store, 'phaseTemplateItem', [{ template: template.id, type: projectType.id }], { template: template.id, type: projectType.id })?.code).toBe('WORK_TEMPLATE_TYPE_TWICE');
    expect(items()).toEqual([]);
    expect(store.undoStack().length).toBe(depth);
    expect(store.table('phaseTemplate').get(template.id)!._v).toBe(version);
    // A read-only workspace says so instead of checking.
    store.setReadOnly('Opened read-only');
    expect(checkPick(store, 'phaseTemplateItem', [], { template: template.id, type: projectType.id })).not.toBeNull();
  });
});
