// Port of Tst_GuideDates.TestLeadTimes, TestDatesCells, TestAnchor and of
// Tst_GuideLists.TestListFilter: the same entries, the same cells (the dates
// are ISO texts here: serial 46000 is 2025-12-09, 46100 is 2026-03-19).
import { describe, expect, it } from 'vitest';
import { activitiesCell, commonLead, groupLeadTimes, leadCell, leadInput, proposedAnchor, startAnchor, startCell, type LeadEntry } from '../../../src/domain/guide/leads';
import { filteredEmptyText, filterRows, newChosen, oneLine } from '../../../src/domain/guide/lists';
import { createI18n } from '../../../src/application/i18n/i18n';
import { GUIDE_TEXTS } from '../../../src/application/guide/texts';
import { trackerPack } from '../../../src/packs/tracker';
import { START_ANCHOR } from '../../../src/packs/tracker/features/guide';

const entry = (code: string, name: string, lead: number, after: string, root: boolean, date = ''): LeadEntry => ({ code, name, lead, after, root, date });
const D46000 = '2025-12-09';
const D46100 = '2026-03-19';

describe('the lead times of a project by type (R-CFG-43, F-CFG-35)', () => {
  it('groups the open activities by type, code case aside, and says mixed when they differ (R-CFG-43)', () => {
    const rows = groupLeadTimes([
      entry('LAUNCH_GATE_A', 'Gate A Completion', 90, 'eCAR Approval', true),
      entry('DEV_RM_ALLOC', 'Raw Material Allocation', 120, 'Gate B Completion (NNPO Placed)', false),
      entry('DEV_RM_ALLOC', 'Raw Material Allocation', 100, 'Gate B Completion (NNPO Placed)', false, D46000),
      entry('dev_shd', 'Substantiation Hardware Development', 90, '', false),
      entry('DEV_SHD', 'Substantiation Hardware Development', 90, 'DVP Approval', false),
      entry('NEW_TYPE', 'New Type', -1, '', false),
    ]);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ code: 'LAUNCH_GATE_A', cell: '90', common: 90, root: true });
    expect(rows[1]).toMatchObject({ cell: 'mixed (100-120)', common: -1, count: 2, dated: 1, date: D46000, root: false });
    expect(rows[2]).toMatchObject({ cell: '90', after: 'DVP Approval' });
    expect(rows[3]!.cell).toBe('(none)');
    expect(leadCell(90, 90, true)).toBe('mixed (90, none)');
    expect(groupLeadTimes([])).toHaveLength(0);
    expect(commonLead([rows[0]!, rows[2]!])).toBe(90);
    expect(commonLead([rows[0]!, rows[1]!])).toBe(-1);
  });

  it('shows the start date of the project and how many activities are dated (R-CFG-43, C-CFG-46)', () => {
    const rows = groupLeadTimes([
      entry('LAUNCH_GATE_A', 'Gate A Completion', 90, 'eCAR Approval', true, D46100),
      entry('DEV_SHD', 'Substantiation\tHardware', 90, 'DVP Approval', false),
    ]);
    expect(startCell(rows, START_ANCHOR)).toBe(`Gate A Completion: ${D46100}`);
    expect(startCell([], START_ANCHOR)).toBe('not set');
    expect(activitiesCell(0, 0)).toBe('none');
    expect(activitiesCell(12, 0)).toBe('12, none dated');
    expect(activitiesCell(12, 5)).toBe('12, 5 dated');
    expect(activitiesCell(12, 12)).toBe('12, all dated');
    expect(oneLine('Substantiation\tHardware')).toBe('Substantiation Hardware');
  });

  it('proposes Gate A as the anchor of a start date, else the first project step (C-CFG-45, F-SCH-23)', () => {
    const base = [
      entry('INIT_TRANSITION_REQUEST', 'Transition project request', 15, '', true),
      entry('LAUNCH_GATE_A', 'Gate A Completion', 90, '', true),
      entry('DEV_DVP', 'DVP Approval', 30, '', false),
      entry('DEV_DVP', 'DVP Approval', 30, '', false),
    ];
    let rows = groupLeadTimes(base);
    expect(START_ANCHOR).toBe('LAUNCH_GATE_A');
    expect(proposedAnchor(rows, START_ANCHOR)).toBe('LAUNCH_GATE_A');
    expect(startAnchor(rows, START_ANCHOR)).toBe('LAUNCH_GATE_A');
    expect(rows[2]).toMatchObject({ name: 'DVP Approval', lines: 2, root: false });
    rows = groupLeadTimes([entry('LAUNCH_GATE_A', 'Gate A Completion', 90, '', true, D46100), entry('DEV_DVP', 'DVP Approval', 30, '', false)]);
    expect(proposedAnchor(rows, START_ANCHOR)).toBe('LAUNCH_GATE_A');
    rows = groupLeadTimes([entry('INIT_TRANSITION_REQUEST', 'Transition project request', 15, '', true, D46000), entry('DEV_DVP', 'DVP Approval', 30, '', false, '2026-01-28')]);
    expect(proposedAnchor(rows, START_ANCHOR)).toBe('INIT_TRANSITION_REQUEST');
    expect(proposedAnchor([], START_ANCHOR)).toBe('');
  });

  it('reads a typed lead time: whole days, 0 or more; blank = back to the default (R-CFG-43)', () => {
    expect([leadInput(' 45 '), leadInput('0'), leadInput(''), leadInput('-3'), leadInput('4.5'), leadInput('abc')]).toEqual([45, 0, null, undefined, undefined, undefined]);
  });
});

describe('the lists of the guide: Search, New and All (F-CFG-37, R-CFG-38)', () => {
  const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: GUIDE_TEXTS });
  const say = (key: string, params?: Record<string, unknown>): string => i18n.t(key, params);
  const rows = [
    { id: 'id-1', cells: ['P-100', 'Bracket line'] }, { id: 'id-2', cells: ['P-200', 'Seal kit'] }, { id: 'id-3', cells: ['Q-300', 'Bracket, spare'] },
  ];
  const isNew = (id: string): boolean => id !== 'id-1';

  it('searches every visible cell, case and spaces aside, never the hidden key, within New or All (R-CFG-38)', () => {
    expect(filterRows(rows, '', false, isNew)).toHaveLength(3);
    expect(filterRows(rows.slice(0, 1), ' bracket ', false, isNew)).toHaveLength(1);
    expect(filterRows(rows.slice(0, 1), 'id-1', false, isNew)).toHaveLength(0);
    expect(filterRows(rows, '', true, isNew).map((row) => row.id)).toEqual(['id-2', 'id-3']);
    expect(filterRows(rows, 'BRACKET', true, isNew).map((row) => row.cells[0])).toEqual(['Q-300']);
    expect(filterRows(rows, 'p-', false, isNew)).toHaveLength(2);
    expect(filterRows(rows, 'zzz', false, isNew)).toHaveLength(0);
    expect(filterRows([], '', false, isNew)).toHaveLength(0);
  });

  it('shows New first when the session created rows, and keeps the choice of the user (R-CFG-38)', () => {
    expect([newChosen(undefined, 2), newChosen(undefined, 0), newChosen('all', 2), newChosen('new', 0)]).toEqual([true, false, false, true]);
    expect([say('guide.list.new', { count: 2 }), say('guide.list.all', { count: 3 })]).toEqual(['New (2)', 'All (3)']);
  });

  it('says why a list is empty, in the words of the Tracker (R-CFG-38, F-CFG-37)', () => {
    const nouns = (one: string, many: string) => ({ one, many });
    expect(filteredEmptyText(0, true, '', 'No project yet.', nouns('project', 'projects'), say)).toBe('No project yet.');
    expect(filteredEmptyText(12, true, '', 'x', nouns('project', 'projects'), say)).toBe('Nothing new yet. Show all to see the 12 existing projects.');
    expect(filteredEmptyText(1, true, '', 'x', nouns('part', 'parts'), say)).toBe('Nothing new yet. Show all to see the existing part.');
    expect(filteredEmptyText(4, false, ' abc ', 'x', nouns('PN Level', 'PN Levels'), say)).toBe("No PN Level matches 'abc'.");
    expect(filteredEmptyText(4, true, 'abc', 'x', nouns('part', 'parts'), say)).toContain('Show all');
  });
});
