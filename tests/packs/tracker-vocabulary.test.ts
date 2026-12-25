// The vocabularies, the delivered data and the constants of the Tracker data model
// (inventory 02 § 3.2 to 3.6), read on a Tracker workspace as the application reads them:
// Dom_Rules, Dom_BudgetTree, Dom_Forecast, Doc_Rules, Dom_EceRules, Dom_Views, schema/tables.yaml.
import { describe, expect, it } from 'vitest';
import { budgetContext } from '../../src/application/budget/context';
import { MAX_ID_ATTEMPTS, uniqueUuid } from '../../src/domain/util/ids';
import { OFF_TARGET_SHOWN } from '../../src/domain/budget-adjust/texts';
import { effective } from '../../src/domain/data/effective';
import { cappedList } from '../../src/domain/util/text';
import { trackerFixture, type TrackerFixture } from '../application/work/support';
import contractJson from './tracker-contract.json';
import { byTable, entity, field, ids, list, pack, seed, values, withRole } from './tracker-helpers';

const contract = contractJson as unknown as { counts: Record<string, number>; activityTypeCodesInOrder: string[] };

/** The value in force of a field: the stored one, else what it inherits, else what an empty value means. */
const read = (fx: TrackerFixture, entityKey: string, rec: Record<string, unknown>, fieldKey: string): unknown =>
  effective(fx.ws.store, fx.ws.settings, entityKey, rec as never, fieldKey);

/** What a list field reads when it is left empty, on a live workspace. */
async function emptyReads(fx: TrackerFixture, listId: string, typed: unknown): Promise<unknown> {
  return fx.ws.lists.resolve(listId, typed);
}

describe('Tracker vocabularies: closed lists, their default and their legacy spellings', () => {
  it('C-DAT-80, C-DAT-81, C-DAT-82 Project Status, Project Phase, GWT Gate Status: empty reads the first value', async () => {
    const fx = await trackerFixture();
    expect(values('PROJECT_STATUS')).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);
    expect(values('PROJECT_PHASE')).toEqual(['INITIATING', 'DEFINING', 'PLANNING', 'LAUNCHING', 'EXECUTING', 'CLOSING']);
    expect(values('GWT_GATE_STATUS')).toEqual(['NOT_STARTED', 'IN_PROGRESS', 'PASSED', 'ON_HOLD']);
    expect(field('project', 'status').emptyMeans).toBe('ACTIVE');
    expect(field('project', 'phase').emptyMeans).toBe('INITIATING');
    expect(field('project', 'gwtGateStatus').emptyMeans).toBe('NOT_STARTED');
    // A project created without them is ACTIVE, INITIATING.
    expect(read(fx, 'project', fx.project, 'status')).toBe('ACTIVE');
    expect(read(fx, 'project', fx.project, 'phase')).toBe('INITIATING');
    // R-DAT-06 (R7): a value out of the list is refused, never replaced by a default.
    expect(fx.ws.store.tryTx({ label: 'x' }, (w) => w.update('project', fx.project.id, { status: 'PAUSED' }))).toMatchObject({ ok: false });
    expect(fx.get('project', fx.project.id).status ?? '').toBe('');
  });

  it('C-DAT-83, C-DAT-84 record status Active/Inactive; work status with the spellings COMPLETE and CANCELED still read', async () => {
    const fx = await trackerFixture();
    expect(values('RECORD_STATUS')).toEqual(['Active', 'Inactive']);
    expect(field('part', 'status').list).toBe('RECORD_STATUS');
    expect(field('supplier', 'status').list).toBe('RECORD_STATUS');
    expect(values('WORK_STATUS')).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
    for (const key of ['transition', 'activity', 'task']) expect(field(key, 'status'), key).toMatchObject({ list: 'WORK_STATUS', emptyMeans: 'OPEN' });
    expect(await emptyReads(fx, 'WORK_STATUS', 'COMPLETE')).toBe('COMPLETED');
    expect(await emptyReads(fx, 'WORK_STATUS', 'canceled')).toBe('CANCELLED');
    // R-DAT-06 (R7): case, spaces, hyphens and underscores do not count.
    expect(await emptyReads(fx, 'WORK_STATUS', 'in_progress')).toBe('IN PROGRESS');
    expect(await emptyReads(fx, 'WORK_STATUS', ' In-Progress ')).toBe('IN PROGRESS');
    expect(await emptyReads(fx, 'WORK_STATUS', 'DONE')).toBeUndefined();
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, status: 'COMPLETE' });
    expect(a.status).toBe('COMPLETED');
  });

  it('C-DAT-85, C-DAT-86, C-DAT-87 purchase order, budget baseline version and document statuses', () => {
    expect(values('PO_STATUS')).toEqual(['OPEN', 'ISSUED', 'RECEIVED', 'CLOSED', 'CANCELLED']);
    expect(field('purchaseOrder', 'status')).toMatchObject({ list: 'PO_STATUS', emptyMeans: 'OPEN' });
    expect(withRole('PO_STATUS', 'closed')).toEqual(['CLOSED', 'CANCELLED']);
    expect(values('BASELINE_STATUS')).toEqual(['DRAFT', 'CURRENT', 'SUPERSEDED']);
    expect(field('baselineVersion', 'status').list).toBe('BASELINE_STATUS');
    expect([withRole('BASELINE_STATUS', 'draft'), withRole('BASELINE_STATUS', 'current'), withRole('BASELINE_STATUS', 'superseded')])
      .toEqual([['DRAFT'], ['CURRENT'], ['SUPERSEDED']]);
    expect(values('REFERENCE_STATUS')).toEqual(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED']);
    expect(field('externalRef', 'status')).toMatchObject({ list: 'REFERENCE_STATUS', emptyMeans: 'DRAFT' });
  });

  it('C-DAT-88, C-DAT-89, C-DAT-90 entry types, budget types and expense categories with their reserved values', async () => {
    const fx = await trackerFixture();
    expect(values('ENTRY_TYPE')).toEqual(['BASELINE', 'FORECAST', 'ACTUAL']);
    expect([withRole('ENTRY_TYPE', 'baseline'), withRole('ENTRY_TYPE', 'forecast'), withRole('ENTRY_TYPE', 'actual')])
      .toEqual([['BASELINE'], ['FORECAST'], ['ACTUAL']]);
    expect(values('BUDGET_TYPE')).toEqual(['MANAGED', 'CAPITAL', 'UNKNOWN']);
    expect(withRole('BUDGET_TYPE', 'reserved')).toEqual(['UNKNOWN']);
    expect(field('activityType', 'defaultBudgetType').emptyMeans).toBe('MANAGED');
    expect(values('EXPENSE_CATEGORY')).toEqual([
      'SUBSTANTIATION', 'QUALITY', 'TRAVEL_EXPENSES', 'TOOLING', 'RAW_MATERIALS', 'ENGINEERING', 'OTHER', 'ADJUSTMENT',
    ]);
    expect(withRole('EXPENSE_CATEGORY', 'reserved')).toEqual(['ADJUSTMENT']);
    expect(withRole('EXPENSE_CATEGORY', 'default')).toEqual(['OTHER']);
    // The reserved values are never offered for an entry: the lists the budget reads leave them out.
    const ctx = budgetContext(fx.ws)!;
    const offered = (listId: string): string[] => ctx.lists.offered(listId).map((value) => value.value).filter((value) => !ctx.lists.hasRole(listId, value, 'reserved'));
    expect(offered('BUDGET_TYPE')).toEqual(['MANAGED', 'CAPITAL']);
    expect(offered('EXPENSE_CATEGORY')).toHaveLength(7);
  });

  it('C-DAT-91, C-DAT-92, C-DAT-93 spread modes (empty = EQUAL, shown "Even"), sourcing roles, levels (TRANSITION shown "PN Level")', async () => {
    const fx = await trackerFixture();
    expect(values('SPREAD_MODE')).toEqual(['START', 'END', 'EQUAL', 'MANUAL']);
    expect(list('SPREAD_MODE').values.map((value) => value.label)).toEqual(['Start', 'End', 'Even', 'Manual']);
    expect(field('activity', 'spreadMode').emptyMeans).toBe('EQUAL');
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    expect(read(fx, 'activity', a, 'spreadMode')).toBe('EQUAL');
    expect(fx.ws.lists.label('SPREAD_MODE', 'EQUAL')).toBe('Even');
    // The label reads back to its value: what a grid shows can be pasted.
    expect(fx.ws.lists.resolve('SPREAD_MODE', 'equal')).toBe('EQUAL');
    expect(values('SOURCING_ROLE')).toEqual(['CURRENT', 'FUTURE']);
    expect(withRole('SOURCING_ROLE', 'default')).toEqual([]);
    expect(field('sourcing', 'role').emptyMeans).toBeUndefined();
    expect(values('LEVEL')).toEqual(['PROJECT', 'TRANSITION']);
    expect(field('activityType', 'level').emptyMeans).toBe('TRANSITION');
    expect(fx.ws.lists.label('LEVEL', 'TRANSITION')).toBe('PN Level');
    expect(field('milestone', 'level').list).toBe('LEVEL');
  });

  it('C-DAT-94, C-DAT-95, C-DAT-96, C-DAT-97 role and document scopes, ECE scope and cost categories, provenance, adjustment scopes', async () => {
    const fx = await trackerFixture();
    expect(values('ROLE_SCOPE')).toEqual(['PROJECT', 'TRANSITION', 'BOTH']);
    expect(field('role', 'scope').emptyMeans).toBe('BOTH');
    expect(values('REFERENCE_SCOPE')).toEqual(['PROJECT', 'TRANSITION']);
    expect(values('ECE_SCOPE')).toEqual(['LEGACY', 'APU', 'OTHER']);
    expect(field('eceEntry', 'scope').emptyMeans).toBe('LEGACY');
    expect(values('COST_CATEGORY')).toEqual(['Labour', 'Direct services', 'Material', 'Tooling', 'Information']);
    expect(withRole('COST_CATEGORY', 'out-of-budget')).toEqual(['Information']);
    // Provenance: free text never refused; empty reads MANUAL.
    expect(values('SOURCE_TYPE').slice(0, 5)).toEqual(['MANUAL', 'ECE', 'WATS', 'DERIVED', 'ADJUSTMENT']);
    expect(list('SOURCE_TYPE').strict).toBe(false);
    for (const [key, name] of [['activity', 'sourceType'], ['activity', 'costSource'], ['budgetEntry', 'sourceType'], ['externalRef', 'sourceType']] as const) {
      expect(field(key, name), `${key}.${name}`).toMatchObject({ list: 'SOURCE_TYPE', emptyMeans: 'MANUAL' });
    }
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, sourceType: 'LEGACY_TOOL' });
    expect(a.sourceType).toBe('LEGACY_TOOL');
    expect(values('ADJUSTMENT_SCOPE')).toEqual(['ALL', 'MANAGED', 'CAPITAL', 'GROUP', 'TOTAL']);
  });

  it('C-DAT-98 named Schedule views: two sheets, five modes, empty mode = Dates', () => {
    expect(values('SCHEDULE_SHEET')).toEqual(['PROJECT', 'PART']);
    expect(values('SCHEDULE_MODE')).toEqual(['Dates', 'Next Deadline', 'Comments', 'Dates + Tasks', 'Comments + Tasks']);
    expect(field('scheduleView', 'mode')).toMatchObject({ list: 'SCHEDULE_MODE', emptyMeans: 'Dates' });
    expect(field('scheduleView', 'sheet').list).toBe('SCHEDULE_SHEET');
    expect((entity('scheduleView').uniques ?? []).map((unique) => unique.fields)).toEqual([['sheet', 'name']]);
  });

  it('C-DAT-99 what an empty yes/no reads, table by table', async () => {
    const fx = await trackerFixture();
    expect(field('activityType', 'isActive').emptyMeans).toBe(true);
    expect(field('referenceType', 'isActive').emptyMeans).toBe(false);
    expect(field('role', 'isActive').emptyMeans).toBe(true);
    expect(field('employee', 'isActive').emptyMeans).toBe(true);
    expect(field('valueList', 'isActive').emptyMeans).toBe(true);
    expect(field('assignment', 'isPrimary').emptyMeans).toBe(false);
    // "Yes" or empty (= no) for the two flags the Tracker stores as text.
    for (const [key, name] of [['activityType', 'parallelWithPrevious'], ['stage', 'onTransitions']] as const) {
      expect(field(key, name).kind, `${key}.${name}`).toBe('bool');
      expect(field(key, name).options?.['exportBool'], `${key}.${name}`).toEqual(['Yes', '']);
    }
    const type = fx.partTypes[0]!;
    fx.ws.store.tx({ label: 'empty' }, (w) => w.update('activityType', type.id, { isActive: null }));
    expect(read(fx, 'activityType', fx.get('activityType', type.id), 'isActive')).toBe(true);
  });
});

describe('Tracker delivered data: written once into an empty table (F-DAT-27)', () => {
  it('F-DAT-27, C-DAT-103, C-DAT-104 the two lists a team edits: 12 project types, 8 substantiation types, seeded once', async () => {
    const fx = await trackerFixture();
    expect(values('PROJECT_TYPE')).toEqual([
      'TRANSFER', 'RESOURCING', 'INSOURCING', 'NEW_SOURCE', 'OTHER', 'P&WC Strategic Transition',
      'Supplier Initiated - T1 Subtier Resourcing', 'Low Level Spares Transition', 'Supplier Initiated - T1 Relocation',
      'Supplier Initiated - T1 Subtier Relocation', 'Non-WT/ Distributor VC Change (Add, Remove, Change)', 'Unknown',
    ]);
    expect(values('SUBSTANTIATION_TYPE')).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP']);
    expect(fx.ws.lists.values('PROJECT_TYPE').map((value) => value.value)).toEqual(values('PROJECT_TYPE'));
    expect(fx.ws.seed.lists['PROJECT_TYPE']).toBe(12);
    expect(fx.ws.seed.lists['SUBSTANTIATION_TYPE']).toBe(8);
    // An empty Project Type reads as the first value of the list.
    expect(list('PROJECT_TYPE').emptyIsFirst).toBe(true);
    expect(fx.ws.seed.records).toMatchObject({ currency: 2, stage: 5, activityType: 76, role: 23, milestoneTemplate: 1, milestone: 7 });
  });

  it('C-DAT-105 the five project stages: ids, names, colours, order; S04 to S06 on PN Levels; S03 never given again', async () => {
    const fx = await trackerFixture();
    expect(seed('stage').map((row) => [row['id'], row['name'], row['color'], row['sortOrder'], row['onTransitions']])).toEqual([
      ['S01', 'Sourcing Strategy', '#1f2a44', 1, false],
      ['S02', 'Project Launch', '#22a7d6', 2, false],
      ['S04', 'Development', '#f2c500', 3, true],
      ['S05', 'Substantiation', '#9b3f73', 4, true],
      ['S06', 'Project Take over', '#3dbf9a', 5, true],
    ]);
    // The next stage is S07: the floor keeps S03 (withdrawn) and every delivered id from being handed out again.
    const made = fx.ws.store.tx({ label: 'stage' }, (w) => w.insert('stage', { name: 'Closing', color: '#101010' }).id);
    expect(made).toBe('S07');
  });

  it('C-DAT-106 the Milestone template DEFAULT: seven Milestones with their level, closing type and required types', () => {
    expect(seed('milestoneTemplate')).toEqual([{ id: 'DEFAULT', name: 'Default (from catalogue)' }]);
    expect(seed('milestone').map((row) => [row['sortOrder'], row['name'], row['level'], row['closingType'] ?? '', (row['requiredTypes'] as string[]).join(';')])).toEqual([
      [1, 'Initiating', 'PROJECT', 'INIT_TRANSITION_REQUEST', 'INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION'],
      [2, 'Pre-Gate A', 'PROJECT', 'LAUNCH_PRE_GATE_A', 'LAUNCH_PRE_GATE_A'],
      [3, 'Gate A', 'PROJECT', 'LAUNCH_GATE_A', 'LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR'],
      [4, 'Gate B', 'PROJECT', 'LAUNCH_GATE_B', 'LAUNCH_GATE_B'],
      [5, 'Gate C', 'TRANSITION', 'TAKEOVER_GCA', 'TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA'],
      [6, 'Post-Gate C - Transition Completed', 'TRANSITION', 'TAKEOVER_SAPPC', 'TAKEOVER_SAPPC'],
      [7, 'Post-Gate C - Project Closing', 'PROJECT', '', ''],
    ]);
    expect(ids('milestone')).toEqual(['DEFAULT-01', 'DEFAULT-02', 'DEFAULT-03', 'DEFAULT-04', 'DEFAULT-05', 'DEFAULT-06', 'DEFAULT-07']);
  });

  it('C-DAT-107, C-DAT-108 the eSync phase template built from the delivered list; the catalogue of 76 activity types', () => {
    expect(seed('phaseTemplate')).toEqual([{ id: 'PTPL-01', name: 'eSync' }]);
    expect(seed('phaseTemplateItem')).toHaveLength(contract.counts['esyncRows']!);
    expect(ids('activityType')).toEqual(contract.activityTypeCodesInOrder);
    expect(ids('activityType')).toHaveLength(76);
    // The two codes data update 5 added.
    const type = (id: string) => seed('activityType').find((row) => row['id'] === id)!;
    expect(type('INIT_QUOTE_RECEIVED')).toMatchObject({ name: 'Quote Received', level: 'PROJECT' });
    expect(type('DEV_NRE')).toMatchObject({ name: 'NRE' });
    expect(type('DEV_NRE')['level'] ?? 'TRANSITION').toBe('TRANSITION');
    // Every type carries its defaults: status, lead time, stage.
    for (const row of seed('activityType')) {
      expect(row['defaultStatus'], String(row['id'])).toBe('OPEN');
      expect(ids('stage'), String(row['id'])).toContain(row['stage']);
    }
  });

  it('C-DAT-109, C-DAT-110, C-DAT-111 the 23 roles, the delivered document types and the empty ECE map', () => {
    expect(seed('role')).toHaveLength(23);
    expect(seed('role').map((row) => row['code'])).toEqual(expect.arrayContaining(['PROJECT_LEADER', 'STO_PE']));
    expect(seed('referenceType')).toHaveLength(contract.counts['referenceTypes']!);
    expect(ids('referenceType')).toEqual(expect.arrayContaining(['CRAM', 'NNPO', 'ECE', 'FORM_5012']));
    // The ECE -> activity rules are written by the import screen: none is delivered.
    expect(seed('eceActivityMap')).toEqual([]);
    expect((byTable('tb_ece_activity_map').uniques ?? []).map((unique) => unique.fields)).toEqual([['eceCategory', 'eceType']]);
  });

  it('C-DAT-76, C-DAT-78 the delivered currencies: USD at rate 1 and CAD without a rate; an empty project currency reads USD', async () => {
    const fx = await trackerFixture();
    expect(seed('currency')).toEqual([{ id: 'USD', rate: '1' }, { id: 'CAD' }]);
    expect(fx.ws.store.table('currency').all().map((row) => [row.id, row.rate ?? ''])).toEqual([['USD', '1'], ['CAD', '']]);
    // R-DAT-56 (Dom_Rules.StoredCurrency, Ref_Projects.NewValues): a blank Budget Currency reads USD and does NOT follow
    // the default currency; a new project stores the default of the day, and a later default leaves it as it is.
    expect(field('project', 'budgetCurrency').emptyMeans).toBe('USD');
    expect(field('project', 'budgetCurrency').inherit).toBeUndefined();
    expect(fx.project.budgetCurrency).toBe('USD');
    expect(read(fx, 'project', fx.project, 'budgetCurrency')).toBe('USD');
    fx.ws.settings.set('Tracker_DefaultCurrency', 'CAD');
    expect(read(fx, 'project', fx.project, 'budgetCurrency')).toBe('USD');
    expect(read(fx, 'project', { ...fx.project, budgetCurrency: null }, 'budgetCurrency')).toBe('USD');
  });
});

describe('Tracker constants of the data model', () => {
  it('C-DAT-63, C-DAT-64, C-DAT-66 archivable statuses, the 18 tables of a project, the tables that are soft-deleted', () => {
    expect(withRole('PROJECT_STATUS', 'archivable')).toEqual(['COMPLETED', 'CANCELLED']);
    expect(pack.entities.filter((def) => def.archiveScope === 'project')).toHaveLength(18);
    expect(pack.entities.filter((def) => def.removal === 'soft').map((def) => def.exportTable).sort()).toEqual([
      'tb_activities', 'tb_parts', 'tb_project_events', 'tb_projects', 'tb_tasks', 'tb_transition',
    ]);
  });

  it('C-DAT-70, C-DAT-71 twenty tries for a unique id; the readable ids S, TPL-, PTPL-, VW- on two digits, derived -NN and -NNNN', async () => {
    expect(MAX_ID_ATTEMPTS).toBe(20);
    let tries = 0;
    expect(() => uniqueUuid(() => true, 'tb_projects', () => { tries += 1; return 'x'; })).toThrow('No unique id could be generated for tb_projects.');
    expect(tries).toBe(20);
    expect(entity('stage').idSpec).toEqual({ kind: 'sequence', prefix: 'S', pad: 2, floor: 7 });
    expect(entity('milestoneTemplate').idSpec).toMatchObject({ kind: 'sequence', prefix: 'TPL-', pad: 2 });
    expect(entity('phaseTemplate').idSpec).toMatchObject({ kind: 'sequence', prefix: 'PTPL-', pad: 2 });
    expect(entity('scheduleView').idSpec).toMatchObject({ kind: 'sequence', prefix: 'VW-', pad: 2 });
    expect(entity('milestone').idSpec).toMatchObject({ kind: 'derived', parentField: 'template', pad: 2 });
    expect(entity('scheduleBaselineLine').idSpec).toMatchObject({ kind: 'derived', pad: 4 });
    const fx = await trackerFixture();
    const made = fx.ws.store.tx({ label: 'ids' }, (w) => {
      const template = w.insert('milestoneTemplate', { name: 'Mine' }).id;
      return [template, w.insert('milestone', { template, name: 'M1', level: 'PROJECT' }).id, w.insert('phaseTemplate', { name: 'Mine' }).id];
    });
    expect(made).toEqual(['TPL-01', 'TPL-01-01', 'PTPL-02']);
  });

  it('C-DAT-73, C-DAT-74 the lists named in a notice are cut: N items then "... and N other(s)"; four adjustments off target shown', () => {
    expect(cappedList(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 5)).toBe('a, b, c, d, e ... and 2 other(s)');
    expect(cappedList(['a', 'b'], 5)).toBe('a, b');
    expect(OFF_TARGET_SHOWN).toBe(4);
    // Dom_Forecast.NO_RATE_SHOWN: fifteen activities without a rate are named.
    expect((pack.features['variance'] as { caps: Record<string, number> }).caps['noRate']).toBe(15);
  });

  it('C-DAT-102 what the computed forecast depends on: activities, types, projects, PN Levels, currencies, manual spread, default currency', async () => {
    const fx = await trackerFixture();
    const ctx = budgetContext(fx.ws)!;
    const { forecast, currencies } = ctx.options;
    expect(forecast?.spread?.entity).toBe('activitySpread');
    expect(currencies).toMatchObject({ entity: 'currency', defaultSetting: 'Tracker_DefaultCurrency' });
    expect(ctx.work?.options.item.entity).toBe('activity');
    expect(ctx.work?.options.types?.entity).toBe('activityType');
    expect(ctx.work?.levels.map((level) => level.entity)).toEqual(['project', 'transition']);
    expect([byTable('tb_activities').key, byTable('tb_activity_types').key, byTable('tb_projects').key, byTable('tb_transition').key, byTable('tb_currencies').key, byTable('tb_activity_spread').key])
      .toEqual(['activity', 'activityType', 'project', 'transition', 'currency', 'activitySpread']);
  });
});
