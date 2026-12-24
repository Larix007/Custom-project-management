// The user manual of the Tracker v2 (inventory 01) lists what a new tracker
// is delivered with. Each list of the manual is checked here against the data
// of the Tracker pack, value for value — the manual is the authority for
// these entries, the pack is what the application reads.
import { describe, expect, it } from 'vitest';
import { entity, ids, pack, seed, values } from '../packs/tracker-helpers';

const types = () => seed('activityType');
const inStage = (stage: string) => types().filter((type) => type['stage'] === stage);
const codes = (stage: string, level: string) => inStage(stage).filter((type) => type['level'] === level).map((type) => String(type['id']));
const nameOf = (code: string) => String(types().find((type) => type['id'] === code)?.['name']);

describe('what the manual says a tracker is delivered with', () => {
  it('opens the six views of the manual, and the Milestones, as tabs of a project (F-MAN-01)', () => {
    const labels = pack.views.filter((view) => view.scope !== 'workspace').map((view) => view.label);
    for (const label of ['Agenda', 'Gantt Chart', 'Project Schedule', 'PN Level Schedule', 'Budget', 'Budget Variance', 'Milestones']) expect(labels).toContain(label);
  });

  it('orders the objects as the manual does: project, part and supplier before the PN Level, then activity, then task (R-MAN-01)', () => {
    const required = (key: string) => entity(key).fields.filter((field) => field.required && field.ref !== undefined).map((field) => `${field.key}>${field.ref}`);
    const refs = (key: string) => entity(key).fields.filter((field) => field.ref !== undefined).map((field) => `${field.key}>${field.ref}`);
    // A PN Level is a part in a project: both must exist first; its suppliers are named, never required.
    expect(required('transition')).toEqual(['project>project', 'part>part']);
    expect(refs('transition')).toEqual(expect.arrayContaining(['currentSupplier>supplier', 'futureSupplier>supplier']));
    // An activity belongs to a project (its project row) and, for a part step, to a PN Level; a task to an activity.
    expect(required('activity')).toEqual(['type>activityType', 'project>project']);
    expect(refs('activity')).toContain('transition>transition');
    expect(required('task')).toEqual(['activity>activity']);
    // The Project Schedule has one row per project, the PN Level Schedule one per PN Level: a project alone is in the first only.
    const view = (id: string) => pack.views.find((candidate) => candidate.id === id)!;
    expect([view('projectSchedule').level, view('pnSchedule').level]).toEqual(['PROJECT', 'TRANSITION']);
  });

  it('delivers the eight Substantiation Types, in the order of the manual (C-MAN-13)', () => {
    expect(values('SUBSTANTIATION_TYPE')).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP']);
  });

  it('offers the six Project Phases, a field of the project apart from the stages (F-MAN-131, C-MAN-157)', () => {
    expect(values('PROJECT_PHASE').map((value) => value.toLowerCase())).toEqual(['initiating', 'defining', 'planning', 'launching', 'executing', 'closing']);
    expect(entity('project').fields.some((field) => field.list === 'PROJECT_PHASE')).toBe(true);
    expect(seed('stage').map((stage) => String(stage['name']).toLowerCase())).not.toContain('initiating');
  });

  it('classes the amounts in seven Expense Categories, ADJUSTMENT being the system one (C-MAN-76)', () => {
    const all = values('EXPENSE_CATEGORY');
    expect(all.filter((value) => value !== 'ADJUSTMENT')).toHaveLength(7);
    expect(all).toEqual(expect.arrayContaining(['TOOLING', 'OTHER', 'ADJUSTMENT']));
  });

  it('flags a month over 30,000 or 10 % of its forecast, both set in the settings (C-MAN-17, C-MAN-18)', () => {
    const setting = (key: string) => pack.settings.find((candidate) => candidate.key === key)!;
    // Amounts are kept in cents: 3 000 000 cents = 30,000.00.
    expect([setting('Tracker_VarianceAlertAmount').default, setting('Tracker_VarianceAlertAmount').min]).toEqual([3000000, 0]);
    expect([setting('Tracker_VarianceAlertPercent').default, setting('Tracker_VarianceAlertPercent').min]).toEqual([10, 0]);
  });

  it('shows 4 weeks in the Agenda, from 1 to 26 (R-MAN-26, C-MAN-26)', () => {
    const setting = pack.settings.find((candidate) => candidate.key === 'Tracker_AgendaWeeks')!;
    expect([setting.min, setting.max, setting.default]).toEqual([1, 26, 4]);
    expect((pack.features['agenda'] as { weeks: unknown }).weeks).toEqual({ min: 1, max: 26, default: 4 });
  });

  it('calls a Milestone Due Soon within 28 days (C-MAN-70)', () => {
    expect((pack.features['checkpoints'] as { derived: { soonDays: number } }).derived.soonDays).toBe(28);
  });

  it('delivers the document types the manual cites, by scope (C-MAN-125)', () => {
    const scopeOf = (id: string) => seed('referenceType').find((type) => type['id'] === id)?.['scope'];
    expect(seed('referenceType')).toHaveLength(28);
    expect(['ERF', 'QCE', 'PCR'].map(scopeOf)).toEqual(['PROJECT', 'PROJECT', 'PROJECT']);
    expect(['FORM_5012', 'QN', 'RFA', 'NNPO'].map(scopeOf)).toEqual(['TRANSITION', 'TRANSITION', 'TRANSITION', 'TRANSITION']);
    // QUOTE is the folder the quotes are filed in, not a type of the catalogue.
    expect(ids('referenceType')).toEqual(expect.arrayContaining(['RFQ', 'ECE']));
  });
});

describe('the delivered catalogue of activity types, stage by stage (F-MAN-128)', () => {
  it('holds 76 types in five stages, one of them inactive', () => {
    expect(types()).toHaveLength(76);
    expect(seed('stage').map((stage) => `${stage['id']} ${stage['name']}`)).toEqual(['S01 Sourcing Strategy', 'S02 Project Launch', 'S04 Development', 'S05 Substantiation', 'S06 Project Take over']);
    expect(types().filter((type) => type['isActive'] === false).map((type) => `${type['id']} ${type['name']}`)).toEqual(['TAKEOVER_POST_GC_5012 Post Gate C - 5012']);
  });

  it('stage 01 Sourcing Strategy: eleven project steps (C-MAN-144)', () => {
    expect(codes('S01', 'TRANSITION')).toEqual([]);
    expect([...codes('S01', 'PROJECT')].sort()).toEqual([
      'INIT_ERF', 'INIT_HANDOFF', 'INIT_PN_LIST', 'INIT_QUOTE_RECEIVED', 'INIT_RFQ', 'INIT_RFQ_ANALYSIS', 'INIT_SOURCE_SELECTION', 'INIT_SOURCING_CHECKLIST',
      'INIT_SSRB', 'INIT_TRANSITION_REQUEST', 'INIT_WATS_PROJECT',
    ]);
    expect(['INIT_SSRB', 'INIT_SOURCE_SELECTION', 'INIT_QUOTE_RECEIVED', 'INIT_TRANSITION_REQUEST'].map(nameOf))
      .toEqual(['SSRB Sourcing Strategy', 'Source Selected', 'Quote Received', 'Transition project request']);
  });

  it('stage 02 Project Launch: nineteen project steps and three PN Level steps (C-MAN-145)', () => {
    expect([...codes('S02', 'PROJECT')].sort()).toEqual([
      'GA_IPT_MEETING', 'GA_MAME', 'GA_QCE', 'GA_WRITEUP', 'GB_GATE_B', 'GB_SUPPLIER_KICKOFF', 'GB_WBS_IO', 'LAUNCH_BC', 'LAUNCH_CRAM_CR_APPRO', 'LAUNCH_ECAR',
      'LAUNCH_ECE', 'LAUNCH_GATE_A', 'LAUNCH_GATE_B', 'LAUNCH_MAM', 'LAUNCH_PRE_GATE_A', 'PGA_CHECKLIST', 'PGA_MEETING', 'PGA_NHA', 'PGA_PRELIM_IO',
    ]);
    expect([...codes('S02', 'TRANSITION')].sort()).toEqual(['GB_EUS', 'LAUNCH_5012_APPROVAL', 'LAUNCH_LINK_CR']);
    expect(['LAUNCH_ECE', 'LAUNCH_CRAM_CR_APPRO', 'LAUNCH_GATE_B', 'LAUNCH_PRE_GATE_A'].map(nameOf))
      .toEqual(['ECE- Engineering Cost Estimate', 'CRAM/CR Approval', 'Gate B Completion (NNPO Placed)', 'Pre-Gate A Completion']);
    const order = (code: string) => Number(types().find((type) => type['id'] === code)!['sortOrder']);
    expect([order('GA_IPT_MEETING'), order('LAUNCH_GATE_A')]).toEqual([37, 38]);
  });

  it('stage 03 Development: seven PN Level steps (C-MAN-146)', () => {
    expect(codes('S04', 'PROJECT')).toEqual([]);
    expect([...codes('S04', 'TRANSITION')].sort()).toEqual(['DEV_DVP', 'DEV_HPOD', 'DEV_NRE', 'DEV_PPAP', 'DEV_RM_ALLOC', 'DEV_SHD', 'DEV_SUPPLIER_RM']);
    expect(['DEV_PPAP', 'DEV_HPOD'].map(nameOf)).toEqual(['PPAP Interim B Completion', 'Hardware Promise on dock']);
  });

  it('stage 04 Substantiation: twenty-three PN Level steps (C-MAN-147)', () => {
    expect(codes('S05', 'PROJECT')).toEqual([]);
    expect([...codes('S05', 'TRANSITION')].sort()).toEqual([
      'DEV_DVPM', 'DEV_RISK_RELEASE', 'SUBSTANTIATION_3DOWTC', 'SUBSTANTIATION_ABETITC', 'SUBSTANTIATION_ETAB', 'SUBSTANTIATION_FAIR', 'SUBSTANTIATION_FAIR_SUB',
      'SUBSTANTIATION_FAIR_VALIDATION', 'SUBSTANTIATION_FORM3', 'SUBSTANTIATION_FPV', 'SUBSTANTIATION_FTAB', 'SUBSTANTIATION_KCC', 'SUBSTANTIATION_LRS_LAIR',
      'SUBSTANTIATION_OJFC', 'SUBSTANTIATION_OJQC', 'SUBSTANTIATION_PETAB', 'SUBSTANTIATION_PRI', 'SUBSTANTIATION_PTC', 'SUBSTANTIATION_SBS_APPRO', 'SUBSTANTIATION_SPT',
      'SUBSTANTIATION_SXS', 'SUBSTANTIATION_TF', 'SUBSTANTIATION_WC',
    ]);
    expect(['SUBSTANTIATION_SXS', 'SUBSTANTIATION_TF', 'SUBSTANTIATION_ABETITC'].map(nameOf)).toEqual(['Side by Side', 'Trial fit', 'A/B E&Ti Test/Check']);
  });

  it('stage 05 Project Take over: eleven PN Level steps and two project steps (C-MAN-148)', () => {
    expect([...codes('S06', 'TRANSITION')].sort()).toEqual([
      'PGC_BUYER_CHECKLIST', 'PGC_PRODUCTION_STORE', 'TAKEOVER_CHO', 'TAKEOVER_GCA', 'TAKEOVER_PN_COMPLETION', 'TAKEOVER_POST_GC_5012', 'TAKEOVER_POST_GC_PO',
      'TAKEOVER_PPAPIA', 'TAKEOVER_SAPPC', 'TAKEOVER_TRANSITION_DONE', 'TAKEOVER_UPPAP_INTERIM',
    ]);
    expect([...codes('S06', 'PROJECT')].sort()).toEqual(['PGC_POST_MORTEM', 'TAKEOVER_POST_GC_CLOSE']);
  });

  it('is delivered in its current state: the renamed types carry their new names and no stage S03 remains (R-MAN-149)', () => {
    const names = types().map((type) => String(type['name']));
    for (const renamed of ['Source Selected', 'Transition project request', 'ECE- Engineering Cost Estimate', 'Gate B Completion (NNPO Placed)', 'PPAP Interim B Completion',
      'Hardware Promise on dock', 'Side by Side', 'Trial fit', 'A/B E&Ti Test/Check']) expect(names).toContain(renamed);
    for (const former of ['Source Selection', 'Transition Project Request', 'NNPO Placed', 'PPAP Interim B Development', 'Side By Side', 'Trial Fit']) expect(names).not.toContain(former);
    expect(ids('stage')).not.toContain('S03');
    // CRAM/CR Approval and Gate B Completion (NNPO Placed) are project steps.
    expect(['LAUNCH_CRAM_CR_APPRO', 'LAUNCH_GATE_B'].map((code) => types().find((type) => type['id'] === code)!['level'])).toEqual(['PROJECT', 'PROJECT']);
  });

  it('delivers no task template: the checklists of the manual stay a reference, the field is there to write one (F-MAN-130)', () => {
    expect(types().filter((type) => String(type['taskTemplate'] ?? '') !== '')).toEqual([]);
    expect(entity('activityType').fields.some((field) => field.key === 'taskTemplate')).toBe(true);
  });
});

describe('the delivered templates', () => {
  it('Milestone Template DEFAULT: seven Milestones, their level, required types and Closing Activity (C-MAN-150)', () => {
    expect(seed('milestoneTemplate')).toEqual([{ id: 'DEFAULT', name: 'Default (from catalogue)' }]);
    const read = seed('milestone').map((row) => ({
      name: row['name'], level: row['level'], closing: row['closingType'] ? nameOf(String(row['closingType'])) : '', required: (row['requiredTypes'] as string[]).map(nameOf).sort(),
    }));
    expect(read).toEqual([
      { name: 'Initiating', level: 'PROJECT', closing: 'Transition project request', required: ['Source Selected', 'Transition project request'] },
      { name: 'Pre-Gate A', level: 'PROJECT', closing: 'Pre-Gate A Completion', required: ['Pre-Gate A Completion'] },
      { name: 'Gate A', level: 'PROJECT', closing: 'Gate A Completion', required: ['Business Case', 'ECE- Engineering Cost Estimate', 'Gate A Completion', 'MAM Approval', 'eCAR Approval'] },
      { name: 'Gate B', level: 'PROJECT', closing: 'Gate B Completion (NNPO Placed)', required: ['Gate B Completion (NNPO Placed)'] },
      {
        name: 'Gate C', level: 'TRANSITION', closing: 'Gate C Approval',
        required: ['DVP Approval', 'Gate C Approval', 'Hardware Promise on dock', 'PPAP Interim A or full Completion', 'PPAP Interim B Completion', 'Raw Material Allocation', 'Substantiation Hardware Development'],
      },
      { name: 'Post-Gate C - Transition Completed', level: 'TRANSITION', closing: 'SAP Parameters Change', required: ['SAP Parameters Change'] },
      { name: 'Post-Gate C - Project Closing', level: 'PROJECT', closing: '', required: [] },
    ]);
  });

  it('Phase Template eSync: eleven common project steps, then the variants CR, CRAM (with MD-CRAM) and QS (F-MAN-129)', () => {
    expect(seed('phaseTemplate')).toEqual([{ id: 'PTPL-01', name: 'eSync' }]);
    const items = seed('phaseTemplateItem');
    const common = items.filter((item) => (item['substantiationTypes'] as string[]).length === 0);
    expect(common).toHaveLength(11);
    expect(common.every((item) => types().find((type) => type['id'] === item['type'])!['level'] === 'PROJECT')).toBe(true);
    const variants = [...new Set(items.filter((item) => (item['substantiationTypes'] as string[]).length > 0).map((item) => (item['substantiationTypes'] as string[]).join('+')))];
    expect(variants).toEqual(['CR', 'CRAM+MD-CRAM', 'QS']);
    // Every step of a variant lives on the PN Level and has a predecessor: the one of the template, else the one of its type.
    const ofVariants = items.filter((item) => (item['substantiationTypes'] as string[]).length > 0);
    const typeOf = (item: Record<string, unknown>) => types().find((type) => type['id'] === item['type'])!;
    expect(ofVariants.every((item) => typeOf(item)['level'] === 'TRANSITION')).toBe(true);
    expect(ofVariants.filter((item) => (item['predecessors'] as string[]).length === 0 && (typeOf(item)['predecessors'] as string[]).length === 0)).toEqual([]);
  });
});
