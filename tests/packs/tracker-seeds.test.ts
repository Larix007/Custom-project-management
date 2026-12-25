// The delivered content of the Tracker pack against the VBA source (the rules
// replayed independently in `tracker-contract.json`) and against itself.
import { describe, expect, it } from 'vitest';
import {
  activityTypeCodesInOrder, chainedPredecessors, esyncItems, esyncTypeCodes, formerTaskLists, splitCodes,
  storedItems, typeRenames, withDefaultPredecessors, TRACKER_DATA_UPDATE_LEVEL,
} from '../../src/packs/tracker';
import contract from './tracker-contract.json';
import { field, ids, pack, seed, values } from './tracker-helpers';

describe('Tracker pack: delivered content', () => {
  it('delivers the counts of the source', () => {
    expect(TRACKER_DATA_UPDATE_LEVEL).toBe(10);
    expect(contract.counts).toEqual({
      activityTypes: 76, roles: 23, referenceTypes: 28, esyncRows: 55, formerTaskLists: 10, typeRenames: 11,
    });
    expect(seed('activityType')).toHaveLength(76);
    expect(seed('stage')).toHaveLength(5);
    expect(seed('role')).toHaveLength(23);
    // The brief says 26; Doc_Rules.DefaultTypeDefinitions delivers 28 (Tst_Documents asserts 28).
    expect(seed('referenceType')).toHaveLength(28);
    expect(seed('currency')).toEqual([{ id: 'USD', rate: '1' }, { id: 'CAD' }]);
    expect(seed('milestoneTemplate')).toEqual([{ id: 'DEFAULT', name: 'Default (from catalogue)' }]);
    expect(seed('milestone')).toHaveLength(7);
    expect(seed('phaseTemplate')).toEqual([{ id: 'PTPL-01', name: 'eSync' }]);
    expect(seed('phaseTemplateItem')).toHaveLength(55);
    expect(Object.keys(pack.seeds).sort()).toEqual([
      'activityType', 'currency', 'milestone', 'milestoneTemplate', 'phaseTemplate', 'phaseTemplateItem',
      'referenceType', 'role', 'stage',
    ]);
  });

  it('has unique codes, names and sort orders', () => {
    const unique = (items: unknown[]): boolean => new Set(items.map((x) => String(x).toUpperCase())).size === items.length;
    for (const key of Object.keys(pack.seeds)) {
      if (key !== 'role') expect(unique(ids(key)), `${key} ids`).toBe(true);
    }
    expect(unique(seed('activityType').map((t) => t['name']))).toBe(true);
    expect(unique(seed('activityType').map((t) => t['sortOrder']))).toBe(true);
    expect(unique(seed('role').map((r) => r['code']))).toBe(true);
    expect(unique(seed('role').map((r) => r['sortOrder']))).toBe(true);
    expect(unique(seed('referenceType').map((r) => r['sortOrder']))).toBe(true);
    expect(unique(seed('stage').map((s) => s['name']))).toBe(true);
    expect(unique(seed('milestone').map((m) => m['name']))).toBe(true);
  });

  it('delivers every Activity Type with a known stage, level, status and document type', () => {
    const stages = new Set(ids('stage'));
    const documents = new Set(ids('referenceType'));
    for (const type of seed('activityType')) {
      const where = String(type['id']);
      expect(where).toMatch(/^[A-Z0-9_]+$/);
      expect(stages.has(String(type['stage'])), where).toBe(true);
      expect(values('LEVEL'), where).toContain(type['level']);
      expect(type['defaultStatus'], where).toBe('OPEN');
      expect(Number.isInteger(type['defaultLeadTime']) && (type['defaultLeadTime'] as number) >= 0, where).toBe(true);
      if (type['referenceType'] !== undefined) expect(documents.has(String(type['referenceType'])), where).toBe(true);
      // No checklist, parallel flag nor budget default is delivered.
      for (const empty of ['taskTemplate', 'parallelWithPrevious', 'defaultExpenseCategory', 'defaultBudgetType']) {
        expect(empty in type, `${where}.${empty}`).toBe(false);
      }
    }
    expect(seed('activityType').filter((t) => t['isActive'] === false).map((t) => t['id'])).toEqual(['TAKEOVER_POST_GC_5012']);
    expect(seed('activityType').filter((t) => t['level'] === 'PROJECT').length
      + seed('activityType').filter((t) => t['level'] === 'TRANSITION').length).toBe(76);
    expect(seed('activityType').find((t) => t['id'] === 'INIT_QUOTE_RECEIVED')).toMatchObject({
      name: 'Quote Received', sortOrder: 15.5, defaultLeadTime: 15, level: 'PROJECT', stage: 'S01',
    });
    expect(seed('activityType').find((t) => t['id'] === 'GA_QCE')).toMatchObject({
      name: 'Quality Cost Estimate', sortOrder: 31, defaultLeadTime: 20, referenceType: 'QCE', stage: 'S02',
    });
  });

  it('chains the default predecessors in catalogue order (Set_Rules.ChainedPredecessors)', () => {
    expect(activityTypeCodesInOrder).toEqual(contract.activityTypeCodesInOrder);
    const chain = contract.chainedPredecessors as Record<string, string>;
    const codes = new Set(ids('activityType'));
    for (const type of seed('activityType')) {
      const expected = chain[String(type['id'])];
      expect(type['predecessors'], String(type['id'])).toEqual(expected ? [expected] : []);
      for (const code of type['predecessors'] as string[]) expect(codes.has(code)).toBe(true);
    }
    expect(seed('activityType').filter((t) => (t['predecessors'] as string[]).length === 0).map((t) => t['id']))
      .toEqual([activityTypeCodesInOrder[0]]);
    // The rule itself: sort order first, the order of the table on a tie.
    expect([...chainedPredecessors([
      { code: 'B', sortOrder: 2 }, { code: 'A', sortOrder: 1 }, { code: 'C', sortOrder: 2 }, { code: 'A2', sortOrder: 1.5 },
    ])]).toEqual([['A', []], ['A2', ['A']], ['B', ['A2']], ['C', ['B']]]);
    expect(splitCodes(' a; B ,c;;a')).toEqual(['A', 'B', 'C']);
  });

  it('delivers the five stages with their colours (Dom_Rules.DefaultStageRow)', () => {
    expect(seed('stage')).toEqual([
      { id: 'S01', name: 'Sourcing Strategy', color: '#1f2a44', onTransitions: false, sortOrder: 1 },
      { id: 'S02', name: 'Project Launch', color: '#22a7d6', onTransitions: false, sortOrder: 2 },
      { id: 'S04', name: 'Development', color: '#f2c500', onTransitions: true, sortOrder: 3 },
      { id: 'S05', name: 'Substantiation', color: '#9b3f73', onTransitions: true, sortOrder: 4 },
      { id: 'S06', name: 'Project Take over', color: '#3dbf9a', onTransitions: true, sortOrder: 5 },
    ]);
  });

  it('delivers the 23 roles with their scope and the document types with theirs', () => {
    for (const role of seed('role')) {
      expect(['PROJECT', 'BOTH'], String(role['code'])).toContain(role['scope']);
      expect(role['isActive']).toBe(true);
    }
    expect(seed('role')[0]).toEqual({
      code: 'STO_PROJECT', name: 'Support to Operation - Project', scope: 'BOTH', isActive: true, sortOrder: 10,
    });
    expect(seed('role').map((r) => r['sortOrder'])).toEqual(Array.from({ length: 23 }, (_, i) => (i + 1) * 10));
    for (const type of seed('referenceType')) {
      expect(values('REFERENCE_SCOPE'), String(type['id'])).toContain(type['scope']);
      expect(values('DOCUMENT_PHASE'), String(type['id'])).toContain(type['phase']);
    }
    expect(seed('referenceType').find((t) => t['id'] === 'RFA')).toEqual({
      id: 'RFA', name: 'RFA', scope: 'TRANSITION', phase: 'Executing', sortOrder: 535, isActive: true,
    });
    expect(seed('referenceType').find((t) => t['id'] === 'QN')?.['name']).toBe('QN');
    expect(seed('referenceType').find((t) => t['id'] === 'FORM_5012')?.['formNumber']).toBe('5012');
  });

  it('delivers the DEFAULT Milestone Template with its 7 Milestones (Dom_Rules.DefaultGateRow)', () => {
    const types = new Map(seed('activityType').map((t) => [String(t['id']), t]));
    expect(seed('milestone').map((m) => [m['id'], m['name'], m['level'], m['closingType'] ?? null])).toEqual([
      ['DEFAULT-01', 'Initiating', 'PROJECT', 'INIT_TRANSITION_REQUEST'],
      ['DEFAULT-02', 'Pre-Gate A', 'PROJECT', 'LAUNCH_PRE_GATE_A'],
      ['DEFAULT-03', 'Gate A', 'PROJECT', 'LAUNCH_GATE_A'],
      ['DEFAULT-04', 'Gate B', 'PROJECT', 'LAUNCH_GATE_B'],
      ['DEFAULT-05', 'Gate C', 'TRANSITION', 'TAKEOVER_GCA'],
      ['DEFAULT-06', 'Post-Gate C - Transition Completed', 'TRANSITION', 'TAKEOVER_SAPPC'],
      ['DEFAULT-07', 'Post-Gate C - Project Closing', 'PROJECT', null],
    ]);
    expect(seed('milestone')[2]?.['requiredTypes']).toEqual(['LAUNCH_GATE_A', 'LAUNCH_ECE', 'LAUNCH_BC', 'LAUNCH_MAM', 'LAUNCH_ECAR']);
    expect(seed('milestone')[4]?.['requiredTypes']).toEqual([
      'TAKEOVER_GCA', 'DEV_RM_ALLOC', 'DEV_SHD', 'DEV_PPAP', 'DEV_HPOD', 'DEV_DVP', 'TAKEOVER_PPAPIA',
    ]);
    for (const milestone of seed('milestone')) {
      const where = String(milestone['id']);
      const required = milestone['requiredTypes'] as string[];
      expect(milestone['template']).toBe('DEFAULT');
      for (const code of required) expect(types.has(code), `${where}: ${code}`).toBe(true);
      if (milestone['closingType'] === undefined) {
        expect(required, where).toEqual([]);
      } else {
        // The Closing Activity comes first and is an active type of the level of the Milestone.
        expect(required[0], where).toBe(milestone['closingType']);
        expect(types.get(String(milestone['closingType'])), where).toMatchObject({ level: milestone['level'], isActive: true });
      }
    }
    expect(field('project', 'milestoneTemplate').default).toBe('DEFAULT');
  });

  it('builds the eSync Phase Template as the source does (Dom_ESync)', () => {
    expect(esyncItems.map((i) => ({
      code: i.code, lead: i.leadTime, preds: i.predecessors, subst: i.substantiationTypes,
    }))).toEqual(contract.esyncItems);
    const types = new Map(seed('activityType').map((t) => [String(t['id']), t]));
    const variant = (name: string) => esyncItems.filter((i) => i.substantiationTypes.includes(name));
    const common = esyncItems.filter((i) => i.substantiationTypes.length === 0);
    // Tst_Phases.TestESync: 11 project steps, CR 26, CRAM (and MD-CRAM) 10, QS 8.
    expect(common).toHaveLength(11);
    expect(common.every((i) => types.get(i.code)?.['level'] === 'PROJECT')).toBe(true);
    expect(variant('CR')).toHaveLength(26);
    expect(variant('CRAM')).toHaveLength(10);
    expect(variant('MD-CRAM').map((i) => i.code)).toEqual(variant('CRAM').map((i) => i.code));
    expect(variant('QS')).toHaveLength(8);
    expect(esyncItems.filter((i) => i.substantiationTypes.length > 0).every((i) => types.get(i.code)?.['level'] === 'TRANSITION')).toBe(true);
    const item = (code: string, subst?: string) =>
      esyncItems.find((i) => i.code === code && (subst === undefined || i.substantiationTypes.includes(subst)))!;
    expect(item('INIT_SOURCE_SELECTION')).toMatchObject({ leadTime: null, predecessors: [] });
    expect(item('DEV_RM_ALLOC').leadTime).toBe(1);
    expect(item('LAUNCH_ECE').predecessors).toEqual([]);
    expect(item('LAUNCH_CRAM_CR_APPRO').predecessors).toEqual(['LAUNCH_GATE_A']);
    expect(item('DEV_NRE').predecessors).toEqual(['LAUNCH_GATE_B']);
    expect(item('SUBSTANTIATION_FAIR_VALIDATION', 'CRAM')).toMatchObject({ leadTime: null, predecessors: ['DEV_HPOD'] });
    expect(item('DEV_DVPM').predecessors).toHaveLength(15);
    // 38 of the 76 types are the eSync list: the 11 project steps, the 26 of CR, the Buyer Checklist of QS.
    expect(esyncTypeCodes).toHaveLength(38);
    expect(esyncTypeCodes.every((code) => types.has(code))).toBe(true);
  });

  it('keeps the eSync template consistent with the catalogue and the lists', () => {
    const types = new Map(seed('activityType').map((t) => [String(t['id']), t]));
    const known = values('SUBSTANTIATION_TYPE');
    const rows = seed('phaseTemplateItem');
    expect(rows.map((r) => r['id'])).toEqual(Array.from({ length: 55 }, (_, i) => `PTPL-01-${String(i + 1).padStart(2, '0')}`));
    for (const [index, row] of rows.entries()) {
      const where = String(row['id']);
      expect(row['template']).toBe('PTPL-01');
      expect(row['sortOrder']).toBe(index + 1);
      expect(types.get(String(row['type']))?.['isActive'], where).toBe(true);
      for (const code of row['predecessors'] as string[]) expect(types.has(code), `${where}: ${code}`).toBe(true);
      for (const value of row['substantiationTypes'] as string[]) expect(known, where).toContain(value);
      // Every activity but the root has a predecessor, its own or its type's.
      const own = (row['predecessors'] as string[]).length;
      const ofType = (types.get(String(row['type']))?.['predecessors'] as string[]).length;
      if (index > 0) expect(own + ofType, where).toBeGreaterThan(0);
      if ('leadTime' in row) expect(row['leadTime'], where).not.toBe(types.get(String(row['type']))?.['defaultLeadTime']);
      expect('taskTitles' in row, where).toBe(false);
    }
    // A type appears at most once per Substantiation Type, and a common step in no variant.
    for (const name of ['', ...known]) {
      const codes = esyncItems.filter((i) => i.substantiationTypes.length === 0 || i.substantiationTypes.includes(name)).map((i) => i.code);
      expect(new Set(codes).size, name).toBe(codes.length);
    }
  });

  it('applies the template rules on other inputs too', () => {
    const rows = withDefaultPredecessors([
      ['A', null, '', ''], ['B', 5, '', ''], ['X', 1, '', 'CR'], ['Y', 2, '', 'CR'], ['Z', 3, 'A;B', 'QS'], ['C', null, '', ''],
    ]);
    expect(rows.map((r) => r.predecessors)).toEqual([[], ['A'], ['B'], ['X'], ['A', 'B'], ['B']]);
    const stored = storedItems(rows, new Map([['B', 5], ['X', 9]]), new Map([['B', ['A']], ['Z', ['B', 'A']]]));
    expect(stored.map((r) => [r.leadTime, r.predecessors])).toEqual([
      [null, []], [null, []], [1, ['B']], [2, ['X']], [3, ['A', 'B']], [null, ['B']],
    ]);
  });

  it('keeps the delivered renames and the former checklists against the catalogue', () => {
    const types = new Map(seed('activityType').map((t) => [String(t['id']), t]));
    expect(typeRenames).toHaveLength(11);
    for (const rename of typeRenames) {
      expect(types.get(rename.code)?.['name'], rename.code).toBe(rename.to);
      expect(rename.from).not.toBe(rename.to);
    }
    expect(formerTaskLists.map((l) => [l.type, l.titles.length])).toEqual([
      ['LAUNCH_PRE_GATE_A', 5], ['LAUNCH_ECAR', 6], ['LAUNCH_GATE_A', 12], ['GB_GATE_B', 6], ['GB_SUPPLIER_KICKOFF', 3],
      ['LAUNCH_5012_APPROVAL', 7], ['LAUNCH_GATE_B', 3], ['SUBSTANTIATION_SXS', 2], ['TAKEOVER_GCA', 4],
      ['PGC_BUYER_CHECKLIST', 3],
    ]);
    for (const former of formerTaskLists) {
      expect(types.has(former.type), former.type).toBe(true);
      expect(former.titles.every((title) => title.trim() === title && title.length > 0 && !title.includes('|'))).toBe(true);
    }
    // 2: Tracker data update 8 (F-CFG-41), tests/application/work/level-update.test.ts.
    expect(pack.updates.map((u) => u.number)).toEqual([1, 2]);
    expect(pack.updates[0]?.ops).toHaveLength(13);
  });
});
