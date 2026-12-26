// Oracles ported from the VBA tests of the Tracker (tests/Tst_Phases.bas: names, deletion, a type once, the plan, items, the report, the project form, subsets).
import { sayOf } from '../../../src/application/work/say';
import { TEMPLATE_APPLY_TEXTS } from '../../../src/domain/work/template-texts';
import { templateApplyLabels } from '../../../src/packs/tracker/features/template-messages';
import { describe, expect, it } from 'vitest';
import { freeName, keepCodesOfLevel, milestoneProblem, neighbour, nextPrefixedId, nextStageId, normalizeColor, requiredWithClosing, stageLabel } from '../../../src/domain/work/catalogue';
import { checklistTitles, normalizeChecklist } from '../../../src/domain/work/items';
import {
  addTypeProblem, appliesTo, applyChoiceProblem, countLowerTypes, followedTemplate, leadTimeOf, ownPredecessors, planApplication, reportText,
  reservedValues, storedLeadTime, subsetProblem, subsetsOverlap, templateDeleteProblem, templateNameProblem, typeOpenToAdd, type TemplateItem, type TypeInfo,
} from '../../../src/domain/work/templates';

const types = new Map<string, TypeInfo>([
  ['A', { name: 'Alpha', root: true, active: true }], ['B', { name: 'Bravo', root: false, active: true }],
  ['C', { name: 'Charlie', root: false, active: false }], ['D', { name: 'Delta', root: false, active: true }],
]);
const sample: TemplateItem[] = [
  { type: 'A', titles: 'a1|a2', leadTime: 10 }, { type: 'b', titles: 'b1', predecessors: 'A' }, { type: 'C' }, { type: 'X' }, { type: 'D', leadTime: 5 }, { type: 'B', titles: 'again' },
];

describe('templates (R-SCH-63..73)', () => {
  it('R-SCH-64 names a template: required, unique, never shaped like an id', () => {
    expect(templateNameProblem('', ['eSync'])?.code).toBe('WORK_TEMPLATE_NAME');
    expect(templateNameProblem('  ', [])).not.toBeNull();
    expect(templateNameProblem(' ESYNC ', ['eSync'])?.code).toBe('WORK_TEMPLATE_NAME_TAKEN');
    expect(templateNameProblem('eSync 2', ['eSync'])).toBeNull();
    expect(templateNameProblem(' ptpl-07 ', [], 'PTPL-')?.code).toBe('WORK_TEMPLATE_NAME_ID');
    expect(templateNameProblem('PTPL-eSync', [], 'PTPL-')).toBeNull();
    expect(templateNameProblem('PTPL-', [], 'PTPL-')).toBeNull();
  });

  it('R-SCH-63 numbers the templates and their elements', () => {
    expect(nextPrefixedId([], 'PTPL-')).toBe('PTPL-01');
    expect(nextPrefixedId(['PTPL-01', 'PTPL-03', 'TPL-09'], 'PTPL-')).toBe('PTPL-04');
    expect(nextPrefixedId(['PTPL-01-02', 'PTPL-02-07'], 'PTPL-01-')).toBe('PTPL-01-03');
  });

  it('R-SCH-64 a template that projects follow is not deleted', () => {
    expect(templateDeleteProblem('eSync', 0)).toBeNull();
    expect(templateDeleteProblem('eSync', 2)?.message).toContain('2 project(s) follow it');
    expect(templateDeleteProblem('eSync', 0, 3)?.message).toContain('followed by 3 deleted project(s)');
    expect(templateDeleteProblem('eSync', 1, 3)?.message).toContain('1 project(s) follow it');
  });

  it('R-SCH-66 a type comes once per set of overlapping values', () => {
    const items: TemplateItem[] = [{ type: 'LAUNCH_ECE' }, { type: 'DEV_PPAP' }];
    expect(addTypeProblem(items, 'dev_ppap', '')?.code).toBe('WORK_TEMPLATE_TYPE_TWICE');
    expect(addTypeProblem(items, 'LAUNCH_BC', '')).toBeNull();
    expect(addTypeProblem(items, '', '')?.code).toBe('WORK_TEMPLATE_TYPE_REQUIRED');
    const variants: TemplateItem[] = [{ id: 'T-01', type: 'DEV_SHD', subset: 'CR' }, { id: 'T-02', type: 'DEV_SHD', subset: 'CRAM; MD-CRAM' }];
    expect(addTypeProblem(variants, 'DEV_SHD', 'QS')).toBeNull();
    expect(addTypeProblem(variants, 'DEV_SHD', 'QS; md-cram')?.message).toContain('CRAM; MD-CRAM');
    expect(addTypeProblem(variants, 'DEV_SHD', '')).not.toBeNull();
    expect(addTypeProblem(variants.filter((item) => item.id !== 'T-02'), 'DEV_SHD', 'CRAM; QS')).toBeNull();
    expect(typeOpenToAdd(variants, 'DEV_SHD')).toBe(true);
    expect(typeOpenToAdd([...variants, { type: 'DEV_PPAP' }], 'DEV_PPAP')).toBe(false);
    expect(typeOpenToAdd(variants, 'DEV_HPOD')).toBe(true);
  });

  it('R-SCH-70 plans only what is missing, in the order of the elements', () => {
    const lines = [{ key: 'P1' }, { key: 'P2' }];
    const { plan, skipped } = planApplication(sample, types, lines, true, new Set(['P1#B', '#A']));
    expect(plan.map((entry) => `${entry.line}:${entry.type}:${entry.exists ? 'x' : '+'}`)).toEqual([':A:x', 'P1:B:x', 'P2:B:+', 'P1:D:+', 'P2:D:+']);
    expect(plan[2]!.item.titles).toBe('b1');
    expect(plan[2]!.item.predecessors).toBe('A');
    expect(plan.filter((entry) => !entry.exists)).toHaveLength(3);
    expect(skipped).toEqual([{ type: 'C', name: 'Charlie' }, { type: 'X' }]);
    const fresh = planApplication(sample, types, [{ key: 'P3', subsetValue: '' }], false, new Set());
    expect(fresh.plan.map((entry) => entry.line)).toEqual(['P3', 'P3']);
    expect(fresh.skipped).toHaveLength(2);
    expect(planApplication([], types, lines, true, new Set()).plan).toEqual([]);
  });

  it('R-SCH-70 gives each line the elements its value admits', () => {
    const catalogue = new Map<string, TypeInfo>([
      ['P', { name: 'Project Step', root: true, active: true }], ['C', { name: 'Common', root: false, active: true }],
      ['S', { name: 'Shared', root: false, active: true }], ['R', { name: 'Reserved', root: false, active: true }],
    ]);
    const items: TemplateItem[] = [
      { type: 'P', subset: 'CR' }, { type: 'C' }, { type: 'S', leadTime: 5, predecessors: 'C', subset: 'CR' }, { type: 'S', leadTime: 9, subset: 'CRAM; MD-CRAM' },
      { type: 'R', predecessors: 'S', subset: 'QS' },
    ];
    const lines = [{ key: 'A', subsetValue: 'CR' }, { key: 'B', subsetValue: 'md-cram' }, { key: 'D', subsetValue: '' }, { key: 'E', subsetValue: 'QS' }];
    const found = planApplication(items, catalogue, lines, true, new Set()).plan.map((entry) => `${entry.line}:${entry.type}:${entry.item.predecessors ?? ''}:${entry.item.leadTime ?? ''}`);
    expect(found).toEqual([':P::', 'A:C::', 'B:C::', 'D:C::', 'E:C::', 'A:S:C:5', 'B:S::9', 'E:R:S:']);
    expect(countLowerTypes(items, catalogue)).toBe(1);
    expect(countLowerTypes(items, catalogue, true)).toBe(2);
    expect(reservedValues(items, catalogue)).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS']);
    expect(countLowerTypes(sample, types)).toBe(2);
  });

  it('R-SCH-67, R-SCH-71 an element keeps only what differs from its type', () => {
    expect(storedLeadTime('', 30)).toBeNull();
    expect(storedLeadTime('30', 30)).toBeNull();
    expect(storedLeadTime('45', 30)).toBe(45);
    expect(storedLeadTime('0', null)).toBe(0);
    expect(ownPredecessors('A, B', 'A;B')).toEqual([]);
    expect(ownPredecessors('', 'A;B')).toEqual([]);
    expect(ownPredecessors('b; A', 'A;B')).toEqual(['B', 'A']);
    expect(leadTimeOf(null, 30)).toBe(30);
    expect(leadTimeOf(5, 30)).toBe(5);
    expect(leadTimeOf(null, null)).toBeNull();
  });

  it('R-SCH-09, R-SCH-67 reads the titles of a checklist one per line, each once', () => {
    expect(normalizeChecklist('x\r\n y \n\rX')).toBe('x|y');
    expect(checklistTitles('x| y |x')).toEqual(['x', 'y']);
    expect(checklistTitles('')).toEqual([]);
  });

  it('R-SCH-65 checks the values an element is reserved to', () => {
    const allowed = ['CR', 'CRAM', 'MD-CRAM', 'QS'];
    expect(subsetProblem('', allowed, false, 'Substantiation Types')).toEqual({ stored: [] });
    expect(subsetProblem(' cram ; mdcram, Md - Cram;qs', allowed, false, 'Substantiation Types')).toEqual({ stored: ['CRAM', 'MD-CRAM', 'QS'] });
    const refused = subsetProblem('CR; XYZ', allowed, false, 'Substantiation Types');
    expect(refused.stored).toEqual([]);
    expect(refused.problem?.message).toBe("Substantiation Types: 'XYZ' not in the list (CR, CRAM, MD-CRAM, QS). Separate the values with ';', or leave it empty for all.");
    expect(subsetProblem('CR', allowed, true, 'Substantiation Types').problem?.code).toBe('WORK_TEMPLATE_SUBSET_ROOT');
    expect(subsetsOverlap('', 'CR')).toBe(true);
    expect(subsetsOverlap('CRAM; MD-CRAM', 'md cram')).toBe(true);
    expect(subsetsOverlap('CR', 'CRAM; MD-CRAM')).toBe(false);
    expect(appliesTo('', '')).toBe(true);
    expect(appliesTo('CR', '')).toBe(false);
    expect(appliesTo('CRAM; MD-CRAM', 'MDCRAM')).toBe(true);
    expect(appliesTo('CRAM; MD-CRAM', 'CR')).toBe(false);
  });

  it('R-SCH-72 words the report of an application', () => {
    const base = { template: 'eSync', target: 'P-1', createdLines: [], notes: [], lineNoun: 'PN Level' };
    const say = sayOf({ config: { pack: () => ({ labels: templateApplyLabels }) } as never }, TEMPLATE_APPLY_TEXTS);
    const text = reportText({ ...base, created: 1, subItems: 3, waiting: 2 }, say);
    expect(text).toContain("Phase Template 'eSync' applied to project P-1.");
    expect(text).toContain('1 activity created, with 3 task(s).');
    expect(text).toContain('2 PN Level activities will be created with each new PN Level.');
    const none = reportText({ ...base, created: 0, subItems: 0, waiting: 0 }, say);
    expect(none).toContain('Nothing was missing: no activity or task was created.');
    expect(none).not.toContain('PN Level activit');
    expect(reportText({ ...base, created: 2, subItems: 0, waiting: 0, createdLines: ['P-1: Kickoff'], notes: ['X: not in the catalogue.'] }, say))
      .toContain('Existing activities are left as they are.\n\nCreated:\n- P-1: Kickoff\n\nSkipped or adjusted:\n- X: not in the catalogue.\n');
  });

  it('R-SCH-73 keeps the template a project follows as it is stored', () => {
    expect(followedTemplate('PTPL-01', 'PTPL-02', true)).toBe('PTPL-02');
    expect(followedTemplate('PTPL-01', '', true)).toBe('');
    expect(followedTemplate('', ' PTPL-01 ', true)).toBe('PTPL-01');
    expect(followedTemplate('ptpl-01', 'PTPL-01', true)).toBe('ptpl-01');
    expect(followedTemplate('PTPL-99', '', false)).toBe('PTPL-99');
    expect(applyChoiceProblem(false, '', false)).toBeNull();
    expect(applyChoiceProblem(true, 'PTPL-01', true)).toBeNull();
    expect(applyChoiceProblem(true, '', false)?.code).toBe('WORK_TEMPLATE_CHOICE');
    expect(applyChoiceProblem(true, 'PTPL-99', false)?.message).toContain("'PTPL-99'");
  });
});

describe('stages, milestones, orders (R-SCH-16..20)', () => {
  it('R-SCH-17 numbers and labels the stages, reads a colour', () => {
    expect(nextStageId([])).toBe('S07');
    expect(nextStageId(['S01', 's09', 'S10000', 'X12'])).toBe('S10');
    expect(stageLabel(1, 'Sourcing Strategy')).toBe('01 - Sourcing Strategy');
    expect(normalizeColor('A0B1C2')).toBe('#a0b1c2');
    expect(normalizeColor('#FFF')).toBeNull();
  });

  it('R-SCH-18 names templates freely and puts the closing type first among the required', () => {
    expect(freeName(['Default', 'default (2)'], 'Default')).toBe('Default (3)');
    expect(freeName([], ' Gates ')).toBe('Gates');
    expect(requiredWithClosing('a; B;gate', 'gate')).toEqual(['GATE', 'A', 'B']);
    expect(requiredWithClosing('A;B', '')).toEqual(['A', 'B']);
    expect(keepCodesOfLevel('A;B;C', 'TRANSITION', new Map([['A', 'TRANSITION'], ['B', 'PROJECT']]))).toEqual(['A']);
  });

  it('R-SCH-19 validates a milestone', () => {
    const levels = new Map([['GATE_B', 'TRANSITION'], ['KICKOFF', 'PROJECT']]);
    const label = (key: string): string => (key === 'PROJECT' ? 'Project' : 'PN Level');
    const check = (name: string, level: string, closing: string) => milestoneProblem({ name, level, closing }, ['PROJECT', 'TRANSITION'], levels, label);
    expect(check(' ', 'PROJECT', '')?.code).toBe('WORK_MILESTONE_NAME');
    expect(check('Gate', 'ELSEWHERE', '')?.message).toBe("Gate: the level must be one of Project or PN Level, got 'ELSEWHERE'.");
    expect(check('Gate', 'PROJECT', 'gate_b')?.message).toBe("Gate: the closing type must be an active type of level Project, got 'GATE_B'.");
    expect(check('Gate', 'TRANSITION', 'gate_b')).toBeNull();
    expect(check('Gate', 'TRANSITION', '')).toBeNull();
  });

  it('R-SCH-20 finds the neighbour in a display order; R-SCH-16 writes a flag Yes or empty', () => {
    expect(neighbour(['a', 'b', 'c'], 1, -1)).toBe('a');
    expect(neighbour(['a', 'b', 'c'], 1, 1)).toBe('c');
    expect(neighbour(['a', 'b', 'c'], 0, -1)).toBeUndefined();
    expect(neighbour(['a', 'b', 'c'], 2, 1)).toBeUndefined();
  });
});

describe('texts of the refusals', () => {
  it('every refusal of the engine has a French text with the same placeholders', async () => {
    const { WORK_MESSAGES } = await import('../../../src/domain/work/messages');
    const { WORK_TEXTS } = await import('../../../src/application/work/texts');
    const holes = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!))].sort();
    for (const [code, english] of Object.entries(WORK_MESSAGES)) {
      const french = WORK_TEXTS.fr[`refusal.${code}`];
      expect([code, french === undefined ? null : holes(french)]).toEqual([code, holes(english)]);
    }
  });
});
