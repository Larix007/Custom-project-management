import { describe, expect, it } from 'vitest';
import { buildDemo, demoId, demoIds, type DemoDef } from '../../../src/domain/maintenance/demo';
import type { IsoDate } from '../../../src/domain/util/dates';

const DEMO: DemoDef = {
  suffixed: { project: ['number'] },
  records: [
    { entity: 'project', values: { id: 'demo-p1', number: 'DEMO-001', start: { $days: 0 }, end: { $days: 30 } } },
    { entity: 'task', values: { id: 'demo-t1', project: { $ref: 'demo-p1' }, due: { $days: -45 }, role: { $find: { entity: 'role', field: 'code', value: 'LEAD' } }, tags: [{ $ref: 'demo-p1' }] } },
  ],
};
const TODAY = '2026-03-02' as IsoDate;

describe('demonstration data declared by the pack (Set_Demo)', () => {
  it('F-APP-04 the dates are counted from the day of the load, the references follow the ids', () => {
    const built = buildDemo(DEMO, TODAY, '', undefined, (entity, field, value) => (entity === 'role' && field === 'code' && value === 'LEAD' ? 'role-7' : undefined));
    expect(built).toEqual([
      { entity: 'project', values: { id: 'demo-p1', number: 'DEMO-001', start: '2026-03-02', end: '2026-04-01' } },
      { entity: 'task', values: { id: 'demo-t1', project: 'demo-p1', due: '2026-01-16', role: 'role-7', tags: ['demo-p1'] } },
    ]);
  });

  it('F-APP-04 a second load takes other ids and marks the business keys, so that nothing is overwritten', () => {
    const built = buildDemo(DEMO, TODAY, ' 2');
    expect(built[0]!.values).toMatchObject({ id: 'demo-p1-2', number: 'DEMO-001 2' });
    expect(built[1]!.values).toMatchObject({ id: 'demo-t1-2', project: 'demo-p1-2', role: null });
    expect(demoId('x', '')).toBe('x');
  });

  it('F-APP-04 the records the demonstration wrote are found again, whatever the load, to be removed', () => {
    const existing = new Set(['project:demo-p1', 'task:demo-t1', 'project:demo-p1-2']);
    expect(demoIds(DEMO, (entity, id) => existing.has(`${entity}:${id}`))).toEqual([
      { entity: 'project', id: 'demo-p1' }, { entity: 'task', id: 'demo-t1' }, { entity: 'project', id: 'demo-p1-2' },
    ]);
    expect(demoIds(DEMO, () => false)).toEqual([]);
  });
});
