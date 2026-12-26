// The rules of the catalogues, of the people and of the suppliers, through the store of a Tracker workspace.
import { beforeEach, describe, expect, it } from 'vitest';
import { RefusalError } from '../../../src/domain/model/records';
import { refusalText } from '../../../src/application/i18n/i18n';
import { effectivePredecessors, lineNetwork } from '../../../src/domain/work/deps/network';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
beforeEach(async () => { f = await trackerFixture(); });

const refusal = (run: () => unknown): { code: string; message: string } => {
  try { run(); } catch (error) { if (error instanceof RefusalError) return error.refusal; throw error; }
  throw new Error('expected a refusal');
};
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);

/** The sentence the user reads when the write is refused; '' when it goes through. */
const said = (run: Parameters<typeof tx>[0]): string => {
  const outcome = f.ws.store.tryTx({ label: 'test' }, run);
  return outcome.ok ? '' : refusalText(f.ws.i18n, outcome.refusal);
};

describe('type catalogue (R-SCH-05, R-SCH-06, R-SCH-09, R-SCH-69)', () => {
  it('R-SCH-06 refuses a type that names itself, an unknown type, a loop', () => {
    const [a, b, c] = f.partTypes;
    expect(refusal(() => tx((w) => w.update('activityType', a!.id, { predecessors: [a!.id] }))).code).toBe('WORK_PREDECESSOR_SELF');
    tx((w) => { w.update('activityType', a!.id, { predecessors: [] }); w.update('activityType', b!.id, { predecessors: [a!.id] }); w.update('activityType', c!.id, { predecessors: [b!.id] }); });
    const loop = refusal(() => tx((w) => w.update('activityType', a!.id, { predecessors: [c!.id] })));
    expect(loop.code).toBe('WORK_PREDECESSOR_LOOP');
    expect(loop.message).toContain(`${a!.id} -> ${b!.id} -> ${c!.id} -> ${a!.id}`);
  });

  it('R-SCH-09 normalizes the checklist of a type', () => {
    const type = f.partTypes[0]!;
    tx((w) => w.update('activityType', type.id, { taskTemplate: ' Order |order|  | Receive\nInspect ' }));
    expect(f.get('activityType', type.id).taskTemplate).toBe('Order|Receive|Inspect');
  });

  it('R-SCH-36 refuses own predecessors that close a loop on the line; R-SCH-39 own links replace those of the type', () => {
    const [a, b] = f.partTypes;
    tx((w) => { for (const type of f.partTypes) w.update('activityType', type.id, { predecessors: [] }); w.update('activityType', b!.id, { predecessors: [a!.id] }); });
    const first = f.activity({ transition: f.x1.id, type: a!.id, forecastedCompletionDate: '2027-03-01' });
    const second = f.activity({ transition: f.x1.id, type: b!.id, forecastedCompletionDate: '2027-04-01' });
    const refused = refusal(() => tx((w) => w.update('activity', first.id, { predecessors: [b!.id] })));
    expect(refused.code).toBe('WORK_OWN_PREDECESSOR_LOOP');
    expect(refused.message).toContain('P-100 / 0332417130');
    const effective = effectivePredecessors(f.ctx(), f.get('activity', second.id));
    expect(effective.map((link) => [link.type?.id, link.item?.id, link.source])).toEqual([[a!.id, first.id, 'type']]);
    // R-SCH-69: once B has its own links on the line, the type's links no longer reach it.
    tx((w) => w.update('activity', second.id, { predecessors: [] }));
    expect(lineNetwork(f.ctx(), { level: f.ctx().levels[1]!, id: f.x1.id }).order).not.toBeNull();
  });

  it('R-SCH-40, R-SCH-124 an open item without predecessor follows the first item of its project', () => {
    tx((w) => { for (const type of [...f.partTypes, ...f.projectTypes]) w.update('activityType', type.id, { predecessors: [] }); w.update('activityType', f.partTypes[1]!.id, { predecessors: [f.partTypes[0]!.id] }); });
    const kickoff = f.activity({ type: f.projectTypes[0]!.id, forecastedCompletionDate: '2027-02-01' });
    f.activity({ transition: f.x1.id, type: f.partTypes[0]!.id, forecastedCompletionDate: '2027-03-01' });
    const lone = f.activity({ transition: f.x1.id, type: f.partTypes[2]!.id, forecastedCompletionDate: '2027-03-01' });
    const network = lineNetwork(f.ctx(), { level: f.ctx().levels[1]!, id: f.x1.id });
    expect(network.codes[network.first]).toBe(String(kickoff.type).toUpperCase());
    const links = effectivePredecessors(f.ctx(), f.get('activity', lone.id));
    expect(links.map((link) => [link.item?.id, link.source])).toEqual([[kickoff.id, 'first']]);
  });
});

describe('milestones and stages (R-SCH-17, R-SCH-18, R-SCH-19, R-SCH-91)', () => {
  it('R-SCH-19 a milestone has a name and a closing type of its level; R-SCH-18 the closing type is the first required', () => {
    const [a, b] = f.partTypes;
    const template = tx((w) => w.insert('milestoneTemplate', { name: 'Gates' }));
    expect(refusal(() => tx((w) => w.insert('milestone', { template: template.id, name: ' ', level: 'TRANSITION' }))).code).toBe('WORK_MILESTONE_NAME');
    const wrong = refusal(() => tx((w) => w.insert('milestone', { template: template.id, name: 'Gate A', level: 'PROJECT', closingType: a!.id })));
    expect(wrong.code).toBe('WORK_MILESTONE_CLOSING_LEVEL');
    const gate = tx((w) => w.insert('milestone', { template: template.id, name: 'Gate A', level: 'TRANSITION', closingType: b!.id, requiredTypes: [a!.id, f.projectTypes[0]!.id] }));
    expect(f.get('milestone', gate.id).requiredTypes).toEqual([b!.id, a!.id]);
  });

  it('R-SCH-19 says the refusals of a milestone in the words of Dom_Rules.GateProblem', () => {
    const template = tx((w) => w.insert('milestoneTemplate', { name: 'Gates' }));
    const milestone = (values: Record<string, unknown>) => said((w) => w.insert('milestone', { template: template.id, ...values }));
    expect(milestone({ name: ' ', level: 'TRANSITION' })).toBe('The Milestone has no name.');
    expect(milestone({ name: 'G', level: 'TEAM' })).toBe("G: the level must be Project or PN Level, got 'TEAM'.");
    expect(milestone({ name: 'G', level: 'PROJECT', closingType: f.partTypes[0]!.id }))
      .toBe(`G: the Closing Activity must be an active type of level Project, got '${f.partTypes[0]!.id}'.`);
  });

  it('R-SCH-91 an item a milestone of its project requires cannot be deleted', () => {
    const [a, b] = f.partTypes;
    const template = tx((w) => w.insert('milestoneTemplate', { name: 'Gates' }));
    tx((w) => { w.insert('milestone', { template: template.id, name: 'Gate A', level: 'TRANSITION', closingType: a!.id }); w.update('project', f.project.id, { milestoneTemplate: template.id }); });
    const required = f.activity({ transition: f.x1.id, type: a!.id });
    const free = f.activity({ transition: f.x1.id, type: b!.id });
    const refused = refusal(() => tx((w) => w.softDelete('activity', [required.id])));
    expect(refused.code).toBe('WORK_REQUIRED_BY_MILESTONE');
    expect(refused.message).toContain('"Gate A"');
    tx((w) => w.softDelete('activity', [free.id]));
    // Without the template the item is free again; deleting its whole line is never refused.
    tx((w) => w.softDelete('transition', [f.x1.id]));
    expect(f.get('activity', required.id)._deletedOn).toBeTruthy();
  });

  it('R-SCH-17 a stage has a name and a colour written #rrggbb', () => {
    expect(refusal(() => tx((w) => w.insert('stage', { id: 'S07', name: '', color: '#FFFFFF' }))).code).toBe('WORK_STAGE_NAME');
    expect(refusal(() => tx((w) => w.insert('stage', { id: 'S07', name: 'Launch', color: 'blue' }))).message).toBe("Launch: the colour must read #RRGGBB, got 'blue'.");
    const stage = tx((w) => w.insert('stage', { id: 'S07', name: 'Launch', color: 'A0B1C2' }));
    expect(f.get('stage', stage.id).color).toBe('#a0b1c2');
  });
});

describe('roles and assignments (R-SCH-11, R-SCH-12, R-SCH-47)', () => {
  const people = () => tx((w) => ({
    role: w.insert('role', { code: 'TST', name: 'Tester', scope: 'BOTH' }),
    ana: w.insert('employee', { firstName: 'Ana', lastName: 'Diaz' }),
    bob: w.insert('employee', { firstName: 'Bob' }),
  }));

  it('R-SCH-11 the first holder of a role on a line is primary; ticking Primary unticks the others; the next holder takes over', () => {
    const { role, ana, bob } = people();
    const first = tx((w) => w.insert('assignment', { project: f.project.id, role: role.id, employee: ana.id }));
    expect(f.get('assignment', first.id).isPrimary).toBe(true);
    const second = tx((w) => w.insert('assignment', { project: f.project.id, role: role.id, employee: bob.id }));
    expect(f.get('assignment', second.id).isPrimary).toBeFalsy();
    tx((w) => w.update('assignment', second.id, { isPrimary: true }));
    expect(f.get('assignment', first.id).isPrimary).toBe(false);
    tx((w) => w.remove('assignment', second.id));
    expect(f.get('assignment', first.id).isPrimary).toBe(true);
    // Another line is another holding: its first holder is primary too.
    const onLevel = tx((w) => w.insert('assignment', { project: f.project.id, transition: f.x1.id, role: role.id, employee: bob.id }));
    expect(f.get('assignment', onLevel.id).isPrimary).toBe(true);
    f.ws.store.undo();
    expect(f.ws.store.table('assignment').get(onLevel.id)).toBeUndefined();
  });

  it('R-SCH-11 a role only accepts the level of its scope; R-SCH-47 its scope is not narrowed while an assignment needs it', () => {
    const { role, ana } = people();
    tx((w) => w.insert('assignment', { project: f.project.id, transition: f.x1.id, role: role.id, employee: ana.id }));
    const narrowed = refusal(() => tx((w) => w.update('role', role.id, { scope: 'PROJECT' })));
    expect(narrowed.code).toBe('WORK_ROLE_SCOPE_IN_USE');
    expect(narrowed.message).toContain('- P-100 / 0332417130');
    tx((w) => w.update('role', role.id, { scope: 'TRANSITION' }));
    expect(refusal(() => tx((w) => w.insert('assignment', { project: f.project.id, role: role.id, employee: ana.id }))).code).toBe('WORK_ROLE_SCOPE');
  });

  it('R-SCH-47 names the scope as the role form shows it (Ref_Roles.RoleScopeLabel, Dom_Roles.ScopeRefusal, Tst_Rules)', () => {
    const { role, ana, bob } = people();
    tx((w) => { w.insert('assignment', { project: f.project.id, role: role.id, employee: ana.id }); w.insert('assignment', { project: f.project.id, transition: f.x1.id, role: role.id, employee: bob.id }); });
    const tail = 'Delete these assignments first (Setup > Role Assignments...), or keep the scope.';
    expect(said((w) => w.update('role', role.id, { scope: 'TRANSITION' })))
      .toBe(`The Role Scope of 'TST' cannot become PN Level: the role is assigned on 1 project(s):\n\n- P-100\n\n${tail}`);
    expect(said((w) => w.update('role', role.id, { scope: 'PROJECT' })))
      .toBe(`The Role Scope of 'TST' cannot become PROJECT: the role is assigned on 1 PN Level(s):\n\n- P-100 / 0332417130\n\n${tail}`);
  });

  it('R-SCH-12 a person has a first or a last name, and an e-mail that is an address', () => {
    expect(refusal(() => tx((w) => w.insert('employee', { number: 'E1' }))).code).not.toBe('');
    expect(refusal(() => tx((w) => w.insert('employee', { firstName: 'Ana', email: 'ana' }))).code).toBe('WORK_EMAIL');
    // Dom_Rules.EmployeeProblem: the address typed is named.
    expect(said((w) => w.insert('employee', { firstName: 'Bo', email: 'bo.at.x' }))).toBe("Email 'bo.at.x' is not an address.");
  });
});

describe('sourcing lines and the supplier facade (R-SCH-15, R-SCH-46, R-SCH-116, R-SCH-117, R-SCH-119)', () => {
  const suppliers = () => tx((w) => ({ acme: w.insert('supplier', { number: 'S-1', name: 'Acme' }), beta: w.insert('supplier', { number: 'S-2', name: 'Beta' }) }));

  it('R-SCH-119 the facade of a PN Level copies its first line of each role, amounts in USD only (R-SCH-15)', () => {
    const { acme, beta } = suppliers();
    tx((w) => w.insert('currency', { id: 'EUR', rate: '1.1' }));
    const line = tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'current', supplier: acme.id, unitCost: 1250, plant: 'Lyon' }));
    expect(f.get('sourcing', line.id).role).toBe('CURRENT');
    let level = f.get('transition', f.x1.id);
    expect([level.currentSupplier, level.currentSupplierNumber, level.currentSupplierName, level.currentUnitCost, level.currentPlant]).toEqual([acme.id, 'S-1', 'Acme', 1250, 'Lyon']);
    const future = tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'FUTURE', supplier: beta.id, unitCost: 900, currency: 'EUR' }));
    level = f.get('transition', f.x1.id);
    expect([level.futureSupplierNumber, level.futureUnitCost ?? null]).toEqual(['S-2', null]);
    tx((w) => w.update('sourcing', future.id, { currency: 'USD' }));
    expect(f.get('transition', f.x1.id).futureUnitCost).toBe(900);
    tx((w) => w.remove('sourcing', line.id));
    level = f.get('transition', f.x1.id);
    expect([level.currentSupplier ?? null, level.currentSupplierNumber ?? null, level.currentUnitCost ?? null]).toEqual([null, null, null]);
    f.ws.store.undo();
    expect(f.get('transition', f.x1.id).currentSupplierNumber).toBe('S-1');
  });

  it('R-SCH-116 checks a sourcing line', () => {
    const { acme } = suppliers();
    expect(refusal(() => tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT' }))).message).toBe('The line says nothing: choose a supplier or enter a value.');
    expect(refusal(() => tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: acme.id, dualSourcePercent: 120 }))).code).toBe('WORK_SHARE_RANGE');
    tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: acme.id }));
    const twice = refusal(() => tx((w) => w.insert('sourcing', { transition: f.x1.id, role: 'CURRENT', supplier: acme.id })));
    expect(twice.message).toBe('This PN Level already has the current supplier S-1: edit that line instead.');
    // The same supplier in the other role, or on another PN Level, is fine.
    tx((w) => { w.insert('sourcing', { transition: f.x1.id, role: 'FUTURE', supplier: acme.id }); w.insert('sourcing', { transition: f.x2.id, role: 'CURRENT', supplier: acme.id }); });
  });
});
