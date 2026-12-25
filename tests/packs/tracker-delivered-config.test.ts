// Configuration entries of the Schedule inventories (03, 04) that the Tracker hard-codes and the
// pack delivers as data: closed lists, their historical spellings, the delivered stages, the
// catalogue columns, the sourcing bounds and the facade headers, the verdicts of the batch wizard,
// the limits and words of the project events. Each value is the one of the inventory row.
import { describe, expect, it } from 'vitest';
import { DESIGNATION_LABEL } from '../../src/domain/documents/quotes';
import { verdictOrder, type Verdict } from '../../src/domain/work/batch';
import { EVENT_MONTHS_AFTER, EVENT_MONTHS_BEFORE, monthCaption } from '../../src/domain/work/event-choices';
import { resolveScope, roleAccepts } from '../../src/domain/work/people';
import trackerPack from '../../src/packs/tracker';
import { byTable, entity, field, list, pack, seed, values, withRole } from './tracker-helpers';

const labels = trackerPack.labels;
const headers = (key: string): string[] => entity(key).fields.map((f) => f.label);
const feature = <T>(name: string): T => pack.features[name] as T;

describe('Tracker pack: the closed lists of the Schedule (inventory 03)', () => {
  it('C-SMX-31 the statuses of an activity, a task and a PN Level, the old spellings COMPLETE and CANCELED still read', () => {
    expect(values('WORK_STATUS')).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
    const aliases = Object.fromEntries(list('WORK_STATUS').values.filter((v) => v.aliases).map((v) => [v.value, v.aliases]));
    expect(aliases).toEqual({ COMPLETED: ['COMPLETE'], CANCELLED: ['CANCELED'] });
    for (const key of ['activity', 'task', 'transition']) expect(field(key, 'status').list, key).toBe('WORK_STATUS');
    // The families of states are semantic roles, never a value the engine names.
    expect(withRole('WORK_STATUS', 'closed')).toEqual(['COMPLETED', 'CANCELLED']);
    expect(withRole('WORK_STATUS', 'blocked')).toEqual(['BLOCKED']);
  });

  it('C-SMX-32 the status of a part: Active, Inactive', () => {
    expect(values('RECORD_STATUS')).toEqual(['Active', 'Inactive']);
    expect(field('part', 'status').list).toBe('RECORD_STATUS');
  });

  it('C-SMX-33 P.STAT, P.PHASE and P.GWT are closed lists of the project', () => {
    expect(values('PROJECT_STATUS')).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);
    expect(values('PROJECT_PHASE')).toEqual(['INITIATING', 'DEFINING', 'PLANNING', 'LAUNCHING', 'EXECUTING', 'CLOSING']);
    expect(values('GWT_GATE_STATUS')).toEqual(['NOT_STARTED', 'IN_PROGRESS', 'PASSED', 'ON_HOLD']);
    expect([field('project', 'status').list, field('project', 'phase').list, field('project', 'gwtGateStatus').list])
      .toEqual(['PROJECT_STATUS', 'PROJECT_PHASE', 'GWT_GATE_STATUS']);
  });

  it('C-SMX-34, C-SMX-35 P.TYPE and SUBST read the configurable lists of project types and substantiation types', () => {
    expect(field('project', 'type').list).toBe('PROJECT_TYPE');
    expect(values('PROJECT_TYPE')).toEqual(expect.arrayContaining(['TRANSFER', 'RESOURCING', 'INSOURCING', 'NEW_SOURCE', 'OTHER']));
    expect(field('transition', 'substantiationType').list).toBe('SUBSTANTIATION_TYPE');
    expect(values('SUBSTANTIATION_TYPE')).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP']);
  });

  it('C-SMX-36 P.CUR is a currency of the currencies table, USD and CAD as delivered', () => {
    expect(field('project', 'budgetCurrency')).toMatchObject({ kind: 'ref', ref: 'currency' });
    expect(seed('currency').map((row) => row['id'])).toEqual(['USD', 'CAD']);
  });
});

describe('Tracker pack: the catalogue, the stages and the templates (inventory 04)', () => {
  it('C-SCH-01 the catalogue of activity types: its table, its columns and the 76 delivered types', () => {
    expect(byTable('tb_activity_types').key).toBe('activityType');
    expect(headers('activityType')).toEqual(expect.arrayContaining([
      'Level', 'Stage', 'Sort Order', 'Is Active', 'Default Status', 'Default Lead Time', 'Task Template', 'Predecessors',
      'Parallel With Previous', 'Default Expense Category', 'Default Budget Type', 'Reference Type',
    ]));
    expect(values('LEVEL')).toEqual(['PROJECT', 'TRANSITION']);
    expect(seed('activityType')).toHaveLength(76);
  });

  it('C-SCH-22 the five delivered stages: id, name, colour, On Transitions and order (S03 is retired)', () => {
    expect(seed('stage')).toEqual([
      { id: 'S01', name: 'Sourcing Strategy', color: '#1f2a44', onTransitions: false, sortOrder: 1 },
      { id: 'S02', name: 'Project Launch', color: '#22a7d6', onTransitions: false, sortOrder: 2 },
      { id: 'S04', name: 'Development', color: '#f2c500', onTransitions: true, sortOrder: 3 },
      { id: 'S05', name: 'Substantiation', color: '#9b3f73', onTransitions: true, sortOrder: 4 },
      { id: 'S06', name: 'Project Take over', color: '#3dbf9a', onTransitions: true, sortOrder: 5 },
    ]);
    expect(byTable('tb_project_stages').key).toBe('stage');
  });

  it('C-SCH-25, F-SCH-38 the Phase Templates: the two tables, the columns of an element, the delivered eSync template a project follows', () => {
    expect([byTable('tb_phase_templates').key, byTable('tb_phase_template_items').key]).toEqual(['phaseTemplate', 'phaseTemplateItem']);
    expect(headers('phaseTemplateItem')).toEqual(expect.arrayContaining(['Task Titles', 'Lead Time', 'Predecessors', 'Sort Order', 'Substantiation Types']));
    expect(seed('phaseTemplate')).toEqual([{ id: 'PTPL-01', name: 'eSync' }]);
    // F-SCH-38: the project names the template it follows; applying it is tested in tests/application/work/templates.test.ts.
    expect(field('project', 'phaseTemplate')).toMatchObject({ kind: 'ref', ref: 'phaseTemplate' });
    const templates = feature<{ templates: { entity: string; projectField: string; items: { entity: string } } }>('work').templates;
    expect(templates).toMatchObject({ entity: 'phaseTemplate', projectField: 'phaseTemplate', items: { entity: 'phaseTemplateItem' } });
  });
});

describe('Tracker pack: sourcing lines and roles (inventory 04)', () => {
  const sourcing = feature<{ sourcing: { roleList: string; wholeDays: string[]; baseCurrency: string }; people: { roles: { anyScope: string } } }>('work');

  it('C-SCH-30 the sourcing roles are CURRENT and FUTURE, a closed list', () => {
    expect(values('SOURCING_ROLE')).toEqual(['CURRENT', 'FUTURE']);
    expect(field('sourcing', 'role')).toMatchObject({ list: 'SOURCING_ROLE', required: true });
    expect(sourcing.sourcing.roleList).toBe('SOURCING_ROLE');
  });

  it('C-SCH-33 the bounds of a sourcing line: a share in percent, whole days that are not negative, a currency of the table', () => {
    expect(field('sourcing', 'dualSourcePercent').kind).toBe('percent');
    expect(field('sourcing', 'bufferStockDays')).toMatchObject({ kind: 'integer', min: 0 });
    expect(field('sourcing', 'commercialDelayDays')).toMatchObject({ kind: 'integer', min: 0 });
    expect(sourcing.sourcing.wholeDays).toEqual(['bufferStockDays', 'commercialDelayDays']);
    expect(field('sourcing', 'currency')).toMatchObject({ kind: 'ref', ref: 'currency' });
  });

  it('C-SCH-34 the states of a designated quote, worded as in the Tracker', () => {
    expect(DESIGNATION_LABEL).toEqual({
      valid: 'Valid', expired: 'Expired', noExpiry: 'No expiry', missing: 'Missing', changed: 'Changed', expiredChanged: 'Expired, changed',
    });
    expect(values('QUOTE_STATE')).toEqual(['Valid', 'Expired', 'No expiry']);
  });

  it('C-SCH-35 the fourteen supplier facade columns of a PN Level, under the headers of the export', () => {
    const facade = entity('transition').fields.filter((f) => (f.options as { facade?: unknown } | undefined)?.facade !== undefined);
    expect(facade.map((f) => f.label)).toEqual([
      'PN current supplier code', 'PN Current supplier name', 'PN VSM - USM (current)', 'Actual Cost (USD)', 'Actual NRE (USD)',
      'PN Plant location (current)', 'PN future Supplier code', 'PN future supplier name', 'PN VSM - USM (future)', 'Future Cost (USD)',
      'Future NRE (USD)', 'PN Plant location (future)', 'Actual Supplier ID', 'Future Supplier ID',
    ]);
    const roles = facade.map((f) => (f.options as { facade: { role: string } }).facade.role);
    expect([...new Set(roles)]).toEqual(['CURRENT', 'FUTURE']);
  });

  it('C-SCH-36 only a line in USD (or without a currency) feeds the "(USD)" columns', () => {
    const counted = entity('transition').fields.filter((f) => (f.options as { facade?: { currency?: string } } | undefined)?.facade?.currency !== undefined);
    expect(counted.map((f) => f.label)).toEqual(['Actual Cost (USD)', 'Actual NRE (USD)', 'Future Cost (USD)', 'Future NRE (USD)']);
    expect(counted.every((f) => (f.options as { facade: { currency: string } }).facade.currency === 'USD')).toBe(true);
    expect(sourcing.sourcing.baseCurrency).toBe('USD');
    // An empty currency reads USD: the line then counts.
    expect(field('sourcing', 'currency').emptyMeans).toBe('USD');
  });

  it('C-SCH-56 the scope of a role: PROJECT, TRANSITION or BOTH, an empty scope reading BOTH', () => {
    expect(values('ROLE_SCOPE')).toEqual(['PROJECT', 'TRANSITION', 'BOTH']);
    expect(withRole('ROLE_SCOPE', 'default')).toEqual(['BOTH']);
    expect(sourcing.people.roles.anyScope).toBe('BOTH');
    const levels = values('LEVEL');
    expect([resolveScope('', levels, 'BOTH'), resolveScope('project', levels, 'BOTH')]).toEqual(['BOTH', 'PROJECT']);
    expect([roleAccepts('', 'TRANSITION', levels, 'BOTH'), roleAccepts('PROJECT', 'TRANSITION', levels, 'BOTH')]).toEqual([true, false]);
  });
});

describe('Tracker pack: the batch wizard and the project events (inventory 04)', () => {
  it('C-SCH-42 the verdicts of Add Parts Activities, in their order: Refused, New, New (edited), Exists: skipped', () => {
    const verdicts: Verdict[] = ['exists', 'edited', 'new', 'refused'];
    const ordered = [...verdicts].sort((a, b) => verdictOrder(a) - verdictOrder(b));
    expect(ordered.map((verdict) => labels[`matrix.batch.verdict.${verdict}`])).toEqual(['Refused', 'New', 'New (edited)', 'Exists: skipped']);
  });

  it('C-SCH-55 the limits and the words of the project events', () => {
    expect(field('projectEvent', 'description')).toMatchObject({ required: true, options: { maxLength: 4000 } });
    expect(feature<{ events: { maxDescription: number } }>('work').events.maxDescription).toBe(4000);
    expect([EVENT_MONTHS_BEFORE, EVENT_MONTHS_AFTER]).toEqual([36, 24]);
    expect([labels['work.events.noMonth'], labels['work.events.rootLevel'], labels['work.events.noCategory'], labels['work.events.everyMonth']])
      .toEqual(['(no budget month)', '(project level)', '(no category)', '(every budget month)']);
    const forms = feature<{ forms: Record<string, { titles?: { create?: string; edit?: string }; gestures?: { create?: string; edit?: string } }> }>('forms').forms;
    expect(forms['projectEvent']!.titles).toEqual({ create: 'Add Project Event', edit: 'Edit Project Event' });
    expect(forms['projectEvent']!.gestures).toEqual({ create: 'Add Project Event', edit: 'Edit Project Event' });
    expect([labels['variance.events.title'], entity('projectEvent').labelPlural]).toEqual(['Project Events', 'Project Events']);
    expect([monthCaption('2026-01'), monthCaption('2026-12')]).toEqual(['Jan 2026', 'Dec 2026']);
  });
});
