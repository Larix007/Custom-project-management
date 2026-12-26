// The rows of the Dependencies window over the two levels of a Tracker project
// (Sch_DependencyRows.LinkPreview, AddPredecessor, AddAfter, LinkLine; Dom_Links.Heading, SourceSentence).
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { dependencyLine, lineKeyOfItem } from '../../../src/application/planning/dependency-lines';
import { dependencyHeading, dependencyView, noteText, type DependencyLink } from '../../../src/application/planning/dependency-view';
import { PLANNING_TEXTS } from '../../../src/application/planning/texts';
import { WORK_TEXTS } from '../../../src/application/work/texts';
import type { Writer } from '../../../src/application/ports/store';
import { trackerPack } from '../../../src/packs/tracker';
import { trackerFixture, type TrackerFixture } from '../work/support';

const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: { en: { ...WORK_TEXTS.en, ...PLANNING_TEXTS.en } } });
const t = i18n.t;
let f: TrackerFixture;
const tx = (fn: (w: Writer) => void): void => f.ws.store.tx({ label: 'set up' }, fn);
const linksOf = (id: string): DependencyLink[] => dependencyView(f.ws, id)!.links;
/** Link, Activity, Code, Source, Due, Note: the cells of a row. */
const cells = (link: DependencyLink): string[] => [t(`planning.deps.${link.side}`), link.label, link.code, t(link.sourceKey), link.due, noteText(link, t)];
const headingOf = (id: string): string => dependencyHeading(dependencyView(f.ws, id)!, t);

beforeEach(async () => {
  f = await trackerFixture();
  // Only the types of a test have links: the others follow nothing.
  tx((w) => { for (const type of [...f.partTypes, ...f.projectTypes]) w.update('activityType', type.id, { predecessors: [], taskTemplate: null }); });
});

describe('the links of an activity in the Dependencies window (F-SCH-34)', () => {
  it('R-SCH-42 the heading: type, code, status, due date, float, critical, then where its predecessors come from; a cancelled one is ignored', () => {
    const [a, b] = f.partTypes;
    tx((w) => w.update('activityType', b!.id, { predecessors: [a!.id] }));
    f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01', leadTime: 10 });
    const second = f.activity({ type: b!.id, transition: f.x1.id, forecastedCompletionDate: '2027-04-15', leadTime: 10 });
    expect(headingOf(second.id)).toMatch(new RegExp(`^${b!.name} \\(${b!.id}\\): OPEN, due 2027-04-15, float -?\\d+ d(, critical)?\\. Its predecessors are those of its activity type\\.$`));
    tx((w) => w.update('activity', second.id, { predecessors: [a!.id] }));
    expect(headingOf(second.id)).toMatch(/\. Its predecessors are its own: they replace those of its type\.$/);
    expect(linksOf(second.id).map((link) => t(link.sourceKey))).toContain('Own');
    tx((w) => w.update('activity', second.id, { status: 'CANCELLED' }));
    // Its date is the one it was closed on.
    expect(headingOf(second.id)).toBe(`${b!.name} (${b!.id}): CANCELLED, due 2027-01-15. Cancelled: the dates ignore it.`);
  });

  it('R-SCH-39 a type the line does not hold is still a link, its dates pass through it; the type and its code name each row', () => {
    const [a, b, c] = f.partTypes;
    tx((w) => { w.update('activityType', b!.id, { predecessors: [a!.id] }); w.update('activityType', c!.id, { predecessors: [b!.id] }); });
    f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01' });
    const last = f.activity({ type: c!.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30' });
    const [only] = linksOf(last.id).filter((link) => link.side === 'before') as [DependencyLink];
    // The date of A passes through B: B is the latest, it drives the date.
    expect(cells(only)).toEqual(['Before', b!.name, b!.id, 'Type', '', 'Not in this line: the dates pass through it; Latest: drives the date']);
    expect(only.id).toBeUndefined();
    // A cancelled one lets the dates through as well (IgnoredText); a type made inactive says so.
    const middle = f.activity({ type: b!.id, transition: f.x1.id, forecastedCompletionDate: '2027-05-01' });
    tx((w) => w.update('activity', middle.id, { status: 'CANCELLED' }));
    expect(noteText(linksOf(last.id).find((link) => link.id === middle.id)!, t)).toBe('Cancelled: the dates pass through it; Latest: drives the date');
  });

  it('R-SCH-39, R-SCH-123 a project step in a PN Level: the source "Project step", the activity of the project line named in Note, and the way back', () => {
    const [step] = f.projectTypes;
    const [a] = f.partTypes;
    tx((w) => w.update('activityType', a!.id, { predecessors: [step!.id] }));
    const gate = f.activity({ type: step!.id, forecastedCompletionDate: '2027-02-01' });
    const part = f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-04-15' });
    const other = f.activity({ type: a!.id, transition: f.x2.id, forecastedCompletionDate: '2027-04-20' });
    const [before] = linksOf(part.id) as [DependencyLink];
    expect([before.id, ...cells(before)]).toEqual([gate.id, 'Before', step!.name, step!.id, 'Type', '2027-02-01', 'Project line; Latest: drives the date']);
    const after = linksOf(gate.id).filter((link) => link.side === 'after' && link.id !== undefined);
    expect(after.map((link) => [link.id, noteText(link, t)])).toEqual([[part.id, 'PN Level 0332417130'], [other.id, 'PN Level 0332417131']]);
  });

  it('R-SCH-40, R-SCH-124 an open activity without any predecessor follows F, and F lists its followers on every line', () => {
    const kickoff = f.activity({ type: f.projectTypes[0]!.id, forecastedCompletionDate: '2027-02-01' });
    tx((w) => w.update('activityType', f.partTypes[1]!.id, { predecessors: [f.partTypes[0]!.id] }));
    const lone = f.activity({ type: f.partTypes[2]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01' });
    expect(linksOf(lone.id).map(cells)).toEqual([['Before', f.projectTypes[0]!.name, f.projectTypes[0]!.id, 'Follows F', '2027-02-01', 'Project line; Latest: drives the date']]);
    expect(linksOf(kickoff.id).filter((link) => link.id === lone.id).map(cells)).toEqual([['After', f.partTypes[2]!.name, f.partTypes[2]!.id, 'Follows F', '2027-03-01', 'PN Level 0332417130']]);
  });

  it('R-SCH-39 no type has predecessors: the source is the order of the columns', () => {
    f.activity({ type: f.partTypes[0]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-02-01' });
    const second = f.activity({ type: f.partTypes[1]!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01' });
    expect(headingOf(second.id)).toMatch(/No type has predecessors: each activity follows the columns before it\.$/);
    expect(new Set(linksOf(second.id).map((link) => t(link.sourceKey)))).toEqual(new Set(['Column order']));
  });

  it('R-SCH-125 a line with two open activities of a type: said in the words of the window, no date marked; the activities in the order of the catalogue', () => {
    const [a, b] = f.partTypes;
    tx((w) => w.update('activityType', b!.id, { predecessors: [a!.id] }));
    const second = f.activity({ type: b!.id, transition: f.x1.id, forecastedCompletionDate: '2027-04-15' });
    const first = f.activity({ type: a!.id, transition: f.x1.id, forecastedCompletionDate: '2027-03-01' });
    const at = lineKeyOfItem(f.ws, first.id)!;
    expect(dependencyLine(f.ws, at.projectId, at.key)!.activities.map((activity) => activity.id)).toEqual([first.id, second.id]);
    expect(noteText(linksOf(second.id)[0]!, t)).toBe('Latest: drives the date');
    // A closed activity shows the date it was completed on (Dom_GanttBar.TryEndDate).
    tx((w) => w.update('activity', first.id, { status: 'COMPLETED', completedOn: '2027-01-10' }));
    expect(dependencyLine(f.ws, at.projectId, at.key)!.activities[0]).toMatchObject({ due: '2027-01-10', float: '', critical: false });
  });
});
