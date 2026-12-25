// The vocabularies and constants of the Schedule of the Tracker (Dom_Rules, Dom_Dates, Dom_Sourcing,
// Sch_Sourcing): the pack carries them as data, the engine serves them through its lists and rules.
import { describe, expect, it } from 'vitest';
import { roleProblem } from '../../src/domain/work/sourcing';
import { ENTRY_FLOOR, parseDate, parseDateEntry } from '../../src/domain/util/dates';
import { refOptions } from '../../src/domain/records/refs';
import { trackerFixture } from '../application/work/support';
import { field, ids, seed, values } from './tracker-helpers';

describe('the vocabularies of the Schedule', () => {
  it('R-SCH-13, C-SCH-19, C-SCH-20, C-SCH-21 the closed lists of the project and of the activity (Dom_Rules)', () => {
    expect(values('PROJECT_STATUS')).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);
    expect(values('PROJECT_PHASE')).toEqual(['INITIATING', 'DEFINING', 'PLANNING', 'LAUNCHING', 'EXECUTING', 'CLOSING']);
    expect(values('GWT_GATE_STATUS')).toEqual(['NOT_STARTED', 'IN_PROGRESS', 'PASSED', 'ON_HOLD']);
    // The statuses a type may give its new activities.
    expect(values(field('activityType', 'defaultStatus').list!)).toEqual(expect.arrayContaining(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']));
  });

  it('C-SCH-16 the twelve project types delivered, in their order', () => {
    expect(values('PROJECT_TYPE')).toEqual([
      'TRANSFER', 'RESOURCING', 'INSOURCING', 'NEW_SOURCE', 'OTHER', 'P&WC Strategic Transition', 'Supplier Initiated - T1 Subtier Resourcing',
      'Low Level Spares Transition', 'Supplier Initiated - T1 Relocation', 'Supplier Initiated - T1 Subtier Relocation',
      'Non-WT/ Distributor VC Change (Add, Remove, Change)', 'Unknown',
    ]);
  });

  it('C-SCH-18 a value list: compared by key, the active values offered, the value held stays offered even inactive', async () => {
    const f = await trackerFixture();
    const lists = f.ws.lists;
    // Case and blanks aside.
    expect(lists.resolve('PROJECT_TYPE', '  transfer ')).toBe('TRANSFER');
    expect(lists.setActive('PROJECT_TYPE', 'OTHER', false).ok).toBe(true);
    expect(lists.offered('PROJECT_TYPE').map((value) => value.value)).not.toContain('OTHER');
    expect(lists.offered('PROJECT_TYPE', 'OTHER').map((value) => value.value)).toContain('OTHER');
  });

  it('C-SCH-23, C-SCH-24 the Milestone template DEFAULT and the readable ids: S + 2 digits, <template>-NN', async () => {
    expect(seed('milestoneTemplate')).toEqual([{ id: 'DEFAULT', name: 'Default (from catalogue)' }]);
    expect(seed('milestone').map((row) => row['name'])).toEqual([
      'Initiating', 'Pre-Gate A', 'Gate A', 'Gate B', 'Gate C', 'Post-Gate C - Transition Completed', 'Post-Gate C - Project Closing',
    ]);
    expect(ids('milestone')).toEqual(['DEFAULT-01', 'DEFAULT-02', 'DEFAULT-03', 'DEFAULT-04', 'DEFAULT-05', 'DEFAULT-06', 'DEFAULT-07']);
    const f = await trackerFixture();
    const made = f.ws.store.tx({ label: 'ids' }, (w) => ({
      stage: w.insert('stage', { name: 'Closing', color: '#445566' }).id,
      template: w.insert('milestoneTemplate', { name: 'Second' }).id,
      phases: w.insert('phaseTemplate', { name: 'Other phases' }).id,
    }));
    expect(made.stage).toMatch(/^S\d{2}$/);
    expect(made.template).toMatch(/^TPL-\d{2}$/);
    expect(made.phases).toMatch(/^PTPL-\d{2}$/);
    const milestone = f.ws.store.tx({ label: 'ms' }, (w) => w.insert('milestone', { template: made.template, name: 'First', level: 'PROJECT' }).id);
    expect(milestone).toBe(`${made.template}-01`);
  });

  it('C-SCH-07 the code of a type is formed from its name: 30 characters, "_" between words, _2 for a twin', async () => {
    const f = await trackerFixture();
    const made = f.ws.store.tx({ label: 'types' }, (w) => [
      w.insert('activityType', { name: 'A very long name of activity type indeed', level: 'PROJECT' }).id,
      w.insert('activityType', { name: 'Tooling review', level: 'PROJECT' }).id,
    ]);
    expect(made[0]!.length).toBeLessThanOrEqual(30);
    expect(made[1]).toBe('TOOLING_REVIEW');
  });

  it('C-SCH-10, C-SCH-11 a date typed in a grid is never before 2000-01-01; two-digit years: below 30 is 20xx, else 19xx; day first', () => {
    expect(ENTRY_FLOOR).toBe('2000-01-01');
    expect(parseDateEntry('1999-12-31')).toBeNull();
    expect(parseDateEntry('2000-01-01')).toBe('2000-01-01');
    expect(parseDate('05/03/29')).toBe('2029-03-05');
    expect(parseDate('05/03/30')).toBe('1930-03-05');
    expect(parseDate('31/12/2027')).toBe('2027-12-31');
  });

  it('C-SCH-31, C-SCH-37 a sourcing line and an activity without currency follow the default currency of the tracker, USD', async () => {
    const f = await trackerFixture();
    expect(f.ws.settings.get('Tracker_DefaultCurrency')).toBe('USD');
    expect(field('sourcing', 'currency').inherit).toEqual([{ setting: 'Tracker_DefaultCurrency' }]);
    expect(field('sourcing', 'currency').emptyMeans).toBe('USD');
    expect(field('sourcing', 'role').required).toBe(true);
    expect(values('SOURCING_ROLE')[0]).toBe('CURRENT');
    // R-DAT-56 (Dom_Rules.StoredCurrency): the Budget Currency of a project is stored at its creation; blank, it reads USD.
    expect(field('project', 'budgetCurrency').inherit).toBeUndefined();
    expect(field('project', 'budgetCurrency').emptyMeans).toBe('USD');
    expect(f.project.budgetCurrency).toBe('USD');
  });

  it('C-SCH-32 the shares of a role add up to 100 within 0.001', () => {
    expect(roleProblem('CURRENT', ['S-1', 'S-2'], [60, 40.0005])).toBeNull();
    expect(roleProblem('CURRENT', ['S-1', 'S-2'], [60, 40.002])).not.toBeNull();
  });

  it('C-SCH-57 Active / Inactive (blank = active): an inactive supplier is no longer offered', async () => {
    const f = await trackerFixture();
    expect(values('RECORD_STATUS')).toEqual(['Active', 'Inactive']);
    const made = f.ws.store.tx({ label: 'suppliers' }, (w) => [
      w.insert('supplier', { number: 'S-1', name: 'One' }).id, w.insert('supplier', { number: 'S-2', name: 'Two', status: 'Inactive' }).id,
    ]);
    const offered = refOptions(f.ws.store, field('sourcing', 'supplier')).map((option) => option.id);
    expect(offered).toContain(made[0]);
    expect(offered).not.toContain(made[1]);
  });
});
