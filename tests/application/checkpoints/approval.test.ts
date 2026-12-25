// Approval gates of the generic pack: criteria, approvers, a decision taken in
// one gesture with its history, and the gate that holds the next phase back.
import { beforeEach, describe, expect, it } from 'vitest';
import { decideGate, gatesOfProject, gateView, heldBy, offeredDecisions } from '../../../src/application/checkpoints/approval';
import { checkpointOptions } from '../../../src/application/checkpoints/context';
import { readDerived } from '../../../src/application/checkpoints/derived';
import type { Rec } from '../../../src/domain/model/records';
import { genericFixture } from '../work/support';

type Fixture = Awaited<ReturnType<typeof genericFixture>>;
let f: Fixture;
let phases: Rec[];
let gate: Rec;
let criteria: Rec[];
let approver: Rec;
const tx = <T>(run: (w: Parameters<Parameters<Fixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);
const get = (entity: string, id: string): Rec => f.ws.store.table(entity).get(id)!;

beforeEach(async () => {
  f = await genericFixture();
  tx((w) => {
    phases = ['Cadrage', 'Conception', 'Réalisation'].map((name, index) => w.insert('phase', { project: f.project.id, name, sort: (index + 1) * 10 }));
    gate = w.insert('gate', { project: f.project.id, name: 'Gate 1', phase: phases[0]!.id });
    criteria = ['Budget validé', 'Planning validé'].map((label) => w.insert('gateCriterion', { gate: gate.id, label }));
    const person = w.insert('person', { name: 'Ana Diaz' });
    approver = w.insert('gateApprover', { gate: gate.id, person: person.id, role: 'Sponsor' });
  });
});

describe('approval gates (generic checkpoints, kind "approval")', () => {
  it('the same engine serves both kinds: this pack has approval gates and no derived checkpoints', () => {
    const options = checkpointOptions(f.ws);
    expect(options.approval?.decisions.map((decision) => decision.key)).toEqual(['approve', 'conditions', 'reject', 'defer']);
    expect(options.derived).toBeUndefined();
    expect(readDerived(f.ws)).toBeUndefined();
  });

  it('a gate reads with its criteria, approvers and progress', () => {
    const view = gateView(f.ws, gate.id)!;
    expect([view.name, view.criteria.length, view.approvers.length, view.passed]).toEqual(['Gate 1', 2, 1, false]);
    expect(view.progress).toMatchObject({ met: 0, criteria: 2, approved: 0, approvers: 1, ready: false });
    expect(gatesOfProject(f.ws, f.project.id).map((candidate) => candidate.gate.id)).toEqual([gate.id]);
  });

  it('approving asks for every criterion met and every approver; the refusal says which', () => {
    const offered = () => Object.fromEntries(offeredDecisions(f.ws, gate.id).map((entry) => [entry.decision.key, entry.problem?.code ?? null]));
    expect(offered()).toEqual({ approve: 'GATE_CRITERIA_OPEN', conditions: null, reject: null, defer: null });
    const refused = decideGate(f.ws, { gateId: gate.id, decision: 'approve' }, 'Décider');
    expect(refused.ok).toBe(false);
    tx((w) => { for (const criterion of criteria) w.update('gateCriterion', criterion.id, { met: true }); });
    expect(offered().approve).toBe('GATE_APPROVERS_OPEN');
    tx((w) => w.update('gateApprover', approver.id, { decision: 'APPROVED' }));
    expect(offered().approve).toBeNull();
  });

  it('a decision writes the status that carries its role, the date, the comment and a line of history: one gesture', () => {
    const refused = decideGate(f.ws, { gateId: gate.id, decision: 'conditions', comment: ' ' }, 'Décider');
    expect(!refused.ok && refused.refusal.code).toBe('GATE_COMMENT_REQUIRED');
    const done = decideGate(f.ws, { gateId: gate.id, decision: 'conditions', comment: 'Budget à confirmer' }, 'Décider');
    expect(done.ok).toBe(true);
    expect(get('gate', gate.id)).toMatchObject({ status: 'CONDITIONAL', decidedOn: '2027-01-15', conditions: 'Budget à confirmer' });
    const history = f.ws.store.table('gateDecision').find('gate', gate.id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ decision: 'conditions', decidedOn: '2027-01-15', decidedBy: 'Ana', comment: 'Budget à confirmer' });
    expect(gateView(f.ws, gate.id)!.passed).toBe(true);
    f.ws.store.undo();
    expect(get('gate', gate.id).status).toBe('PLANNED');
    expect(f.ws.store.table('gateDecision').count()).toBe(0);
  });

  it('deferring keeps the gate open with its new date; rejecting closes it without passing it; the history keeps both', () => {
    expect(decideGate(f.ws, { gateId: gate.id, decision: 'defer', date: '2027-03-01', comment: 'Pas prêt' }, 'Décider').ok).toBe(true);
    expect(get('gate', gate.id)).toMatchObject({ status: 'DEFERRED', date: '2027-03-01' });
    expect(decideGate(f.ws, { gateId: gate.id, decision: 'reject', comment: 'Hors budget' }, 'Décider').ok).toBe(true);
    expect([get('gate', gate.id).status, gateView(f.ws, gate.id)!.passed]).toEqual(['REJECTED', false]);
    expect(gateView(f.ws, gate.id)!.history.map((entry) => entry.decision)).toEqual(['defer', 'reject']);
    expect(decideGate(f.ws, { gateId: gate.id, decision: 'unknown' }, 'Décider').ok).toBe(false);
  });

  it('the gate blocks the next phase: it cannot start, by form, grid, paste or import, until the gate is passed', () => {
    expect(heldBy(f.ws, f.project.id, phases[1]!.id)?.id).toBe(gate.id);
    expect(heldBy(f.ws, f.project.id, phases[0]!.id)).toBeUndefined();
    const start = () => f.ws.store.tryTx({ label: 'start' }, (w) => w.update('phase', phases[1]!.id, { status: 'ACTIVE' }));
    const refused = start();
    expect(!refused.ok && refused.refusal.code).toBe('GATE_BLOCKS_STEP');
    expect(f.ws.store.tryTx({ label: 'start' }, (w) => w.update('phase', phases[2]!.id, { status: 'ACTIVE' })).ok).toBe(false);
    // The phase of the gate itself, and a change that starts nothing, are free.
    expect(f.ws.store.tryTx({ label: 'start' }, (w) => w.update('phase', phases[0]!.id, { status: 'ACTIVE' })).ok).toBe(true);
    expect(f.ws.store.tryTx({ label: 'rename' }, (w) => w.update('phase', phases[1]!.id, { name: 'Design' })).ok).toBe(true);
    expect(decideGate(f.ws, { gateId: gate.id, decision: 'conditions', comment: 'ok' }, 'Décider').ok).toBe(true);
    expect(start().ok).toBe(true);
  });

  it('GATE-APPROVAL-BYPASS the status written from a grid, a paste or an import takes the same rule as the decision: no approval while a criterion or an approver is open', async () => {
    const { writeCells } = await import('../../../src/application/records/cell-edits');
    const { updateRecord } = await import('../../../src/application/records/actions');
    const { createI18n, refusalText } = await import('../../../src/application/i18n/i18n');
    const { CHECKPOINT_TEXTS } = await import('../../../src/application/checkpoints/texts');
    const french = createI18n({ locale: 'fr', extra: CHECKPOINT_TEXTS });
    // A pasted cell (the use case of the grid), the form, a raw write: all refused, nothing written.
    const pasted = writeCells(f.ws.store, 'gate', [{ id: gate.id, field: 'status', value: 'APPROVED' }], { label: 'Coller' });
    expect(pasted.ok && pasted.value.written).toBe(0);
    expect(pasted.ok && pasted.value.refusals.map((refused) => refused.refusal.code)).toEqual(['GATE_CRITERIA_OPEN']);
    const form = updateRecord(f.ws.store, 'gate', gate.id, { status: 'APPROVED' });
    expect(!form.ok && form.refusal).toMatchObject({ code: 'GATE_CRITERIA_OPEN', field: 'status', params: { count: 2 } });
    expect(!form.ok && refusalText(french, form.refusal)).toBe('2 critère(s) ne sont pas atteints : atteignez-les, ou approuvez sous conditions.');
    expect(get('gate', gate.id).status).not.toBe('APPROVED');
    // The criteria met, the approver still pending: refused for the approver.
    tx((w) => criteria.forEach((criterion) => w.update('gateCriterion', criterion.id, { met: true })));
    const waiting = f.ws.store.tryTx({ label: 'Import' }, (w) => void w.update('gate', gate.id, { status: 'APPROVED' }));
    expect(!waiting.ok && waiting.refusal.code).toBe('GATE_APPROVERS_OPEN');
    // A status that asks nothing is written as before; everything met, the approval typed in the grid goes through, and is undone.
    expect(updateRecord(f.ws.store, 'gate', gate.id, { status: 'IN_REVIEW' }).ok).toBe(true);
    tx((w) => w.update('gateApprover', approver.id, { decision: 'APPROVED' }));
    const done = writeCells(f.ws.store, 'gate', [{ id: gate.id, field: 'status', value: 'APPROVED' }], { label: 'Coller' });
    expect(done.ok && done.value.written).toBe(1);
    expect(get('gate', gate.id).status).toBe('APPROVED');
    // Approved already: another field of the gate is edited freely, even once a criterion is reopened.
    tx((w) => w.update('gateCriterion', criteria[0]!.id, { met: false }));
    expect(updateRecord(f.ws.store, 'gate', gate.id, { name: 'Gate 1 bis' }).ok).toBe(true);
    // A new gate created approved without its criteria met is refused too; an archive brings one back as stored.
    const fresh = f.ws.store.tryTx({ label: 'Coller' }, (w) => { const made = w.insert('gate', { project: f.project.id, name: 'Gate 2', status: 'APPROVED' }); w.insert('gateCriterion', { gate: made.id, label: 'Ouvert' }); });
    expect(!fresh.ok && fresh.refusal.code).toBe('GATE_CRITERIA_OPEN');
    expect(f.ws.store.tryTx({ label: 'Archive', asStored: true }, (w) => { const made = w.insert('gate', { project: f.project.id, name: 'Gate 3', status: 'APPROVED' }); w.insert('gateCriterion', { gate: made.id, label: 'Ouvert' }); }).ok).toBe(true);
  });
});
