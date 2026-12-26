// The Dependencies window of a work item (Sch_DependencyRows: FloatOf, IsCritical, LinkLine), on a Tracker workspace.
import { describe, expect, it } from 'vitest';
import { DEP_NOTES, dependencyText, dependencyView } from '../../../src/application/planning/dependency-view';
import { trackerFixture } from '../work/support';

describe('the dependencies of a work item', () => {
  it('R-SCH-125, F-SCH-34 shows what the item waits for and what waits for it, the float, the critical path and the latest predecessor', async () => {
    const f = await trackerFixture();
    const [a, b, c] = f.partTypes;
    // b and c wait for a; nothing else on the line.
    f.ws.store.tx({ label: 'links' }, (w) => {
      w.update('activityType', a!.id, { predecessors: [], taskTemplate: null });
      w.update('activityType', b!.id, { predecessors: [a!.id], taskTemplate: null });
      w.update('activityType', c!.id, { predecessors: [a!.id, b!.id], taskTemplate: null });
    });
    const first = f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01', leadTime: 10 });
    const second = f.activity({ type: b!.id, transition: f.x1.id, forecastedCompletionDate: '2027-04-15', leadTime: 10 });
    const third = f.activity({ type: c!.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30', leadTime: 10 });

    const view = dependencyView(f.ws, third.id)!;
    expect([view.code, view.due, view.status]).toEqual([c!.id, '2027-06-30', 'OPEN']);
    const before = view.links.filter((link) => link.side === 'before');
    expect(before.map((link) => [link.id, link.due, link.sourceKey])).toEqual([[first.id, '2027-03-01', 'work.links.source.type'], [second.id, '2027-04-15', 'work.links.source.type']]);
    // The latest predecessor is the one that drives the date: the second, the latest dated.
    expect(before.map((link) => link.notes)).toEqual([[], [DEP_NOTES.latest]]);
    // No item waits for it. A type of the catalogue that follows its type and that no line holds is still a link
    // (Sch_DependencyRows.AddAfter: "Not in this line"), without an item to go to.
    const after = view.links.filter((link) => link.side === 'after');
    expect(after.filter((link) => link.id !== undefined)).toEqual([]);
    expect(after.every((link) => link.notes[0] === DEP_NOTES.notInLine)).toBe(true);

    // The first is waited for by the two others; its float is the room before the next one starts.
    const head = dependencyView(f.ws, first.id)!;
    expect(head.links.filter((link) => link.side === 'after').filter((link) => link.id !== undefined).map((link) => link.id).sort()).toEqual([second.id, third.id].sort());
    expect(head.float).toMatch(/^-?\d+ d$/);
    expect(head.links.filter((link) => link.side === 'before')).toEqual([]);

    // A completed predecessor says so and no longer drives; a cancelled one is ignored.
    f.ws.store.tx({ label: 'close' }, (w) => { w.update('activity', second.id, { status: 'COMPLETED', completedOn: '2027-01-10' }); });
    const closed = dependencyView(f.ws, third.id)!.links.filter((link) => link.side === 'before');
    expect(closed[1]!.notes).toContain(DEP_NOTES.completed);
    // R-SCH-125: float and critical are empty for a closed item.
    expect(dependencyView(f.ws, second.id)).toMatchObject({ float: '', critical: false });
    f.ws.store.tx({ label: 'cancel' }, (w) => { w.update('activity', first.id, { status: 'CANCELLED', cancelReason: 'no longer needed' }); });
    const cancelled = dependencyView(f.ws, third.id)!.links.filter((link) => link.side === 'before');
    expect(cancelled[0]!.notes).toEqual([DEP_NOTES.cancelled]);

    // As text: the heading of Dom_Links.Heading, then the links before and after.
    const text = dependencyText(dependencyView(f.ws, third.id)!, (key) => ({
      'planning.deps.before': 'Before', 'planning.deps.after': 'After', 'planning.deps.none': '(none)', 'planning.deps.due': 'due',
      'planning.deps.float': 'float', 'planning.deps.critical': 'critical', 'planning.deps.latest': 'Latest: drives the date',
      'planning.deps.completed': 'Completed', 'planning.deps.cancelled': 'Cancelled: ignored', 'work.links.source.type': 'from its type',
    } as Record<string, string>)[key] ?? key);
    const lines = text.split('\n');
    expect(lines[0]).toMatch(new RegExp(`\\(${c!.id}\\): OPEN, due 2027-06-30`));
    expect(lines[1]).toBe('Before (2)');
    // The date of a closed activity is the one it was closed on (Sch_DependencyRows.EndOf, Dom_GanttBar.TryEndDate), not its forecast.
    expect(lines[2]).toContain('from its type, due 2027-01-15 - Cancelled: ignored');
    expect(lines[4]).toBe(`After (${after.length})`);
    expect(dependencyView(f.ws, 'nothing')).toBeUndefined();
  });
});
