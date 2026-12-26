// The configuration of the work rules as the Tracker pack delivers it, read through the engine that applies it: the
// statuses, the levels of a type, the bounds and refusals of the dates, the separators of its lists, the fallback
// network, the change of level, what a deletion really erases.
import { beforeEach, describe, expect, it } from 'vitest';
import { changeTypeLevel, levelImpact } from '../../src/application/work/level-change';
import { massSubset, subsetChoices } from '../../src/application/work/mass';
import { typesOfLevel } from '../../src/application/work/queries';
import { saveItemForm } from '../../src/application/work/item-form';
import { refusalText } from '../../src/application/i18n/i18n';
import { bookOf } from '../../src/application/planning/context';
import { columnsOf, encodeRow } from '../../src/domain/archive/tables';
import { RefusalError } from '../../src/domain/model/records';
import { formatPath, splitCodes } from '../../src/domain/work/deps/graph';
import { isTypeActive, statusContext, typeLevel, typesInOrder } from '../../src/domain/work/model';
import { initialStatus, isClosed, resolveStatus } from '../../src/domain/work/status';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

let f: TrackerFixture;
beforeEach(async () => { f = await trackerFixture(); });
const write = (entity: string, id: string, values: Record<string, unknown>) => f.ws.store.tx({ label: 'test', coalesce: false }, (w) => w.update(entity, id, values));
/** The sentence a refused write says: the words of the pack for the code of the refusal. */
const refusalOf = (run: () => unknown): string => {
  try { run(); } catch (error) { if (error instanceof RefusalError) return refusalText(f.ws.i18n, error.refusal); throw error; }
  throw new Error('No refusal.');
};

describe('statuses of the work (Sch_Data, Dom_Rules)', () => {
  it('C-SCH-02 the five statuses in their order; COMPLETE and CANCELED are read; empty reads OPEN', () => {
    const s = statusContext(f.ctx());
    expect(f.ws.lists.offered('WORK_STATUS').map((value) => value.value)).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
    expect([resolveStatus(s, 'complete'), resolveStatus(s, 'Canceled'), resolveStatus(s, 'done')]).toEqual(['COMPLETED', 'CANCELLED', undefined]);
    for (const [entity, field] of [['activity', 'status'], ['task', 'status'], ['transition', 'status']] as const) {
      expect(f.ws.config.entity(entity)?.fields.find((candidate) => candidate.key === field)?.list, entity).toBe('WORK_STATUS');
    }
    expect(resolveStatus(s, f.x1.status) ?? initialStatus(s, null)).toBe('OPEN');
  });

  it('C-SCH-03 COMPLETED and CANCELLED are the closing statuses, and only they', () => {
    const s = statusContext(f.ctx());
    expect(f.ws.lists.offered('WORK_STATUS').map((value) => value.value).filter((value) => isClosed(s, value))).toEqual(['COMPLETED', 'CANCELLED']);
  });

  it('C-SCH-05 an activity created without a status takes the Default Status of its type, else OPEN', () => {
    const s = statusContext(f.ctx());
    expect([initialStatus(s, 'BLOCKED'), initialStatus(s, ''), initialStatus(s, 'unheard of')]).toEqual(['BLOCKED', 'OPEN', 'OPEN']);
    write('activityType', f.partTypes[0]!.id, { defaultStatus: 'BLOCKED' });
    expect(f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id }).status).toBe('BLOCKED');
    expect(f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id }).status).toBe('OPEN');
  });
});

describe('types and their levels (Dom_Rules.NormalizeLevel, Sch_Data)', () => {
  it('R-SCH-08, C-SCH-06 PROJECT or TRANSITION, shown "PN Level"; anything else is read TRANSITION', () => {
    const ctx = f.ctx();
    const levelOf = (level: unknown) => typeLevel(ctx, { ...f.projectTypes[0]!, level })?.key;
    expect([levelOf('PROJECT'), levelOf('project'), levelOf('TRANSITION'), levelOf(null), levelOf('something')]).toEqual(['PROJECT', 'PROJECT', 'TRANSITION', 'TRANSITION', 'TRANSITION']);
    expect(f.ws.lists.offered('LEVEL').map((value) => [value.value, value.label ?? value.value])).toEqual([['PROJECT', 'Project'], ['TRANSITION', 'PN Level']]);
  });

  it('R-SCH-82 the types come by Sort Order, then by name; an empty Is Active reads active', () => {
    const [a, b, c] = f.projectTypes;
    f.ws.store.tx({ label: 'order' }, (w) => {
      w.update('activityType', a!.id, { sortOrder: 900, name: 'Zulu' });
      w.update('activityType', b!.id, { sortOrder: 900, name: 'Alpha step' });
      w.update('activityType', c!.id, { sortOrder: 1 });
    });
    const order = typesInOrder(f.ctx()).map((type) => type.id);
    expect([order[0], order.indexOf(b!.id) < order.indexOf(a!.id)]).toEqual([c!.id, true]);
    expect(typesOfLevel(f.services, 'PROJECT')[0]!.id).toBe(c!.id);
    expect(isTypeActive(f.ctx(), { ...a!, isActive: null })).toBe(true);
    expect(isTypeActive(f.ctx(), { ...a!, isActive: false })).toBe(false);
  });

  it('R-SCH-16 the flags On Transitions and Parallel With Previous are written "Yes" or left empty, never "No"', () => {
    const [stage, type] = [f.ws.store.table('stage').all()[0]!, f.projectTypes[0]!];
    const world = { reader: f.ws.store, settings: f.ws.settings, keys: {} };
    const written = (entity: string, id: string, field: string, flag: boolean): unknown => {
      write(entity, id, { [field]: flag });
      const def = f.ws.config.entity(entity)!;
      const columns = columnsOf(def);
      return encodeRow(world, def, columns, f.get(entity, id))[columns.findIndex((column) => column.field?.key === field)];
    };
    expect([true, false].map((flag) => written('stage', stage.id, 'onTransitions', flag))).toEqual(['Yes', null]);
    expect([true, false].map((flag) => written('activityType', type.id, 'parallelWithPrevious', flag))).toEqual(['Yes', null]);
  });

  it('C-SCH-28 no type has a predecessor: they chain in the order of the columns, Parallel With Previous beside the one before; one link given and the chain is gone', () => {
    const types = f.ws.store.table('activityType').all();
    f.ws.store.tx({ label: 'no link' }, (w) => { for (const type of types) w.update('activityType', type.id, { predecessors: [], parallelWithPrevious: false }); });
    const ordered = typesInOrder(f.ctx()).map((type) => type.id);
    f.ws.store.tx({ label: 'parallel' }, (w) => w.update('activityType', ordered[2]!, { parallelWithPrevious: true }));
    const preds = (): number[][] => { const { ids, nets } = bookOf(f.ws)!.catalogue!; return ordered.slice(0, 4).map((id) => nets[0]!.preds[ids.indexOf(id)]!.map((at) => ordered.indexOf(ids[at]!))); };
    expect(preds()).toEqual([[], [0], [0], [1, 2]]);
    write('activityType', ordered[3]!, { predecessors: [ordered[0]!] });
    expect(preds()).toEqual([[], [], [], [0]]);
  });

  it('C-SCH-08 ";" between predecessors, "|" between task titles', () => {
    expect(splitCodes('launch_ece;GA_QCE')).toEqual(['LAUNCH_ECE', 'GA_QCE']);
    expect(formatPath(['A', 'B', 'A'])).toBe('A -> B -> A');
    const type = f.partTypes[0]!;
    write('activityType', type.id, { taskTemplate: 'Call; then write|Review' });
    const item = f.activity({ transition: f.x1.id, type: type.id });
    expect(f.ws.store.table('task').find('activity', item.id).map((task) => task.title)).toEqual(['Call; then write', 'Review']);
  });
});

describe('dates and lead times (Dom_StartDate, Dom_Rules)', () => {
  const base = () => ({ project: f.project.id, transition: f.x1.id, type: f.partTypes[0]!.id });
  const said = (values: Record<string, unknown>, typed: { start?: boolean; end?: boolean; leadTime?: boolean }): string => {
    const saved = saveItemForm(f.services, { values: { ...base(), ...values }, typed });
    return saved.ok ? 'saved' : refusalText(f.ws.i18n, saved.refusal);
  };

  it('C-SCH-15 each refusal of the dates in the words of the Tracker', () => {
    expect(said({ startDate: '2027-04-01', forecastedCompletionDate: '2027-03-21' }, { start: true, end: true })).toBe('Start Date must be on or before the Forecasted Completion Date.');
    expect(said({ startDate: '1920-01-01', forecastedCompletionDate: '2027-03-21' }, { start: true, end: true })).toBe('Start Date is more than 36500 days before the Forecasted Completion Date: the Lead Time would be too long.');
    expect(said({ startDate: '9999-12-30', leadTime: 30 }, { start: true, leadTime: true })).toBe('Start Date plus the Lead Time is not a valid date.');
    write('activityType', f.partTypes[0]!.id, { defaultLeadTime: null });
    expect(said({ startDate: '2027-03-21', leadTime: 'two weeks' }, { start: true, leadTime: true })).toBe('Lead Time must be a whole number of calendar days, zero or more.');
    expect(said({ startDate: '2027-03-01', forecastedCompletionDate: '2027-03-21', leadTime: 5 }, { start: true, end: true, leadTime: true }))
      .toBe('Start Date, Forecasted Completion Date and Lead Time do not agree (Start Date = Forecasted Completion Date - Lead Time): change two of them only.');
    expect(said({ startDate: '2027-03-01', forecastedCompletionDate: '2027-03-21' }, { start: true, end: true })).toBe('saved');
  });

  it('C-SCH-09 a lead time is a whole number from 0 to 36500 days, wherever it is written', () => {
    const item = f.activity({ ...base() });
    for (const good of [0, 36500]) { write('activity', item.id, { leadTime: good }); expect(f.get('activity', item.id).leadTime).toBe(good); }
    for (const bad of [-1, 1.5, 36501]) expect(refusalOf(() => write('activity', item.id, { leadTime: bad })), String(bad)).not.toBe('');
    expect(f.get('activity', item.id).leadTime).toBe(36500);
  });
});

describe('the Substantiation Types (Dom_Rules.DefaultValues)', () => {
  it('C-SCH-17 the eight values delivered are what a PN Level is offered; a value the team adds is offered too', () => {
    const delivered = ['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP'];
    expect(subsetChoices(f.services)).toEqual(delivered);
    expect(f.ws.lists.addValue('SUBSTANTIATION_TYPE', 'PILOT').ok).toBe(true);
    expect(subsetChoices(f.services)).toEqual([...delivered, 'PILOT']);
    expect(massSubset(f.services, { lineIds: [f.x1.id], value: 'pilot' }).ok).toBe(true);
    expect(f.get('transition', f.x1.id).substantiationType).toBe('PILOT');
  });
});

describe('a change of level and what is deleted (Dom_LevelChange, Dat_Deleted)', () => {
  const convert = (comments: string) => {
    const type = f.partTypes[0]!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    const old = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-10', leadTime: 5, comments });
    return { type, old };
  };

  it('C-SCH-53 the answers offered, in the words of the Tracker, and the head of the notes it leaves', () => {
    const { type, old } = convert('Waiting');
    expect(['convert', 'delete', 'leave'].map((choice) => f.ws.i18n.t(`work.levelChange.${choice}`))).toEqual(['Convert the activities (recommended)', 'Delete the activities', 'Leave them as they are']);
    const impact = levelImpact(f.services, type.id, 'PROJECT');
    expect(impact.ok && impact.value.choices).toEqual(['convert', 'delete']);
    expect(changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' }).ok).toBe(true);
    expect(String(f.get('activity', old.id).comments)).toMatch(/^Waiting \| Change of level \(V-298\): converted to the project activity/);
  });

  it('C-SCH-45 the comments of a conversion stop at 30000 characters', () => {
    const { type, old } = convert('x'.repeat(29990));
    expect(changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' }).ok).toBe(true);
    const comments = f.ws.store.table('activity').all().map((rec) => String(rec.comments ?? ''));
    expect(Math.max(...comments.map((text) => text.length))).toBeLessThanOrEqual(30000);
    expect(String(f.get('activity', old.id).comments)).toContain('Change of level (V-298): converted to');
  });

  it('C-SCH-61 projects, parts, PN Levels, activities, tasks and events are marked deleted and come back; a sourcing line is erased', () => {
    const { store, config } = f.ws;
    expect(['project', 'part', 'transition', 'activity', 'task', 'projectEvent'].map((entity) => config.entity(entity)?.removal)).toEqual(Array(6).fill('soft'));
    expect(config.entity('sourcing')?.removal).toBe('hard');
    const item = f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id });
    store.softDelete('activity', [item.id], { label: 'delete' });
    expect(f.get('activity', item.id)).toMatchObject({ _deletedBy: 'Ana' });
    expect(f.get('activity', item.id)._deletedOn).toBeTruthy();
    expect(store.restore({ entity: 'activity', id: item.id }).refusal).toBeUndefined();
    expect(f.get('activity', item.id)._deletedOn ?? null).toBeNull();
  });
});
