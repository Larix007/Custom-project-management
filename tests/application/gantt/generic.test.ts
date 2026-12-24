// The same Gantt engine on the generic pack: no catalogue of types, phases as
// stages, tasks nested in tasks, approval gates as marks, links between the
// tasks themselves.
import { describe, expect, it } from 'vitest';
import { ganttOptions, type GanttServices } from '../../../src/application/gantt/context';
import { applyDrag, canLink, closeItem, linkItems, ownLinksOf, planDrag, unlinkItems } from '../../../src/application/gantt/edits';
import { buildGantt, type GanttModel } from '../../../src/application/gantt/model';
import { loadGanttSettings, saveGanttSettings, updateGanttOptions } from '../../../src/application/gantt/settings';
import { GANTT_TEXTS } from '../../../src/application/gantt/texts';
import { createI18n } from '../../../src/application/i18n/i18n';
import { PLANNING_TEXTS } from '../../../src/application/planning/texts';
import type { LevelFlags } from '../../../src/domain/gantt/rows';
import { toSerial } from '../../../src/domain/util/dates';
import { genericFixture } from '../work/support';

type Fixture = Awaited<ReturnType<typeof genericFixture>>;
const ALL: LevelFlags = { root: true, line: false, item: true, stages: true, markers: true, subItems: true };
const servicesOf = (f: Fixture, locale: 'en' | 'fr' = 'en'): GanttServices => ({
  ...f.ws, i18n: createI18n({ locale, labels: () => f.ws.config.pack().labels, extra: { en: { ...PLANNING_TEXTS.en, ...GANTT_TEXTS.en }, fr: { ...PLANNING_TEXTS.fr, ...GANTT_TEXTS.fr } } }),
});
const chart = (f: Fixture, levels: Partial<LevelFlags> = {}, locale: 'en' | 'fr' = 'en'): GanttModel =>
  buildGantt(servicesOf(f, locale), { projectId: f.project.id, levels: { ...ALL, ...levels }, showClosed: false, critical: true, links: true });
const due = (f: Fixture, id: string): unknown => f.ws.store.table('workItem').get(id)!.due;

/** Two phases; Plans (2 d) -> Fondations (3 d), a task nested in Fondations, and an approval gate. Today is Friday 2027-01-15. */
function site(f: Fixture) {
  return f.ws.store.tx({ label: 'fixture' }, (w) => {
    const studies = w.insert('phase', { project: f.project.id, name: 'Etudes', sort: 10 }).id;
    const works = w.insert('phase', { project: f.project.id, name: 'Travaux', sort: 20 }).id;
    const a = w.insert('workItem', { project: f.project.id, title: 'Plans', due: '2027-01-15', estimate: 2, phase: studies }).id;
    const b = w.insert('workItem', { project: f.project.id, title: 'Fondations', due: '2027-01-20', estimate: 3, predecessors: [a], phase: works }).id;
    const c = w.insert('workItem', { project: f.project.id, title: 'Ferraillage', due: '2027-01-19', parent: b }).id;
    const gate = w.insert('gate', { project: f.project.id, name: 'Go travaux', date: '2027-01-18' }).id;
    return { studies, works, a, b, c, gate };
  });
}

describe('the chart of a generic project', () => {
  it('F-PLN-27, F-PLN-28, R-PLN-43, R-PLN-45 draws the project, its phases as stage rows, its tasks and the tasks nested in them', async () => {
    const f = await genericFixture();
    const { a, b, c } = site(f);
    const model = chart(f);
    expect(model.rows.map((row) => [row.depth, row.level, row.label])).toEqual([
      [0, 'root', 'CH1 - Chantier'], [1, 'stage', 'Etudes'], [1, 'stage', 'Travaux'], [1, 'item', 'Plans'], [1, 'item', 'Fondations'], [2, 'item', 'Ferraillage'],
    ]);
    const of = (id: string) => model.rows.find((row) => row.itemId === id)!;
    // R-PLN-41: working days back from the due date; a task without estimate is a mark on its date.
    expect(of(a)).toMatchObject({ kind: 'bar', start: toSerial('2027-01-13'), end: toSerial('2027-01-15'), critical: true, float: 0 });
    expect(of(b)).toMatchObject({ kind: 'bar', start: toSerial('2027-01-15'), end: toSerial('2027-01-20'), critical: true });
    expect(of(c)).toMatchObject({ parent: `i:${b}`, critical: false });
    expect(model.rows[1]).toMatchObject({ state: 'rollup', start: of(a).start, end: of(a).end });
    // No line level in this pack: the dialog does not offer it.
    expect(model.available).toMatchObject({ root: true, line: false, item: true, stages: true, markers: true, subItems: true });
    expect(model.legend.map((entry) => entry.name)).toEqual(['Etudes', 'Travaux', '(no stage)']);
    expect(model.links).toEqual([{ from: a, to: b, critical: true }]);
    // Without the nested level the tasks of tasks are not drawn.
    expect(chart(f, { subItems: false }).rows.some((row) => row.itemId === c)).toBe(false);
  });

  it('F-PLN-30, R-PLN-49 draws the approval gates of the project as marks on its row, by their date and state', async () => {
    const f = await genericFixture();
    const { gate } = site(f);
    f.ws.store.tx({ label: 'gate' }, (w) => w.insert('gate', { project: f.project.id, name: 'Lancement', date: '2027-01-11' }));
    const model = chart(f);
    const marks = model.markers.get(model.rows[0]!.id)!.map((mark) => [mark.name, mark.day, mark.state]).sort((x, y) => Number(x[1]) - Number(y[1]));
    expect(marks).toEqual([['Lancement', toSerial('2027-01-11'), 'late'], ['Go travaux', toSerial('2027-01-18'), 'soon']]);
    expect(model.markers.get(model.rows[0]!.id)!.find((mark) => mark.name === 'Go travaux')).toMatchObject({ id: gate, missing: false });
    expect(chart(f, { markers: false }).markers.size).toBe(0);
  });

  it('F-PLN-34 writes the information line and the legend in the language of the user', async () => {
    const f = await genericFixture();
    site(f);
    expect(chart(f).info('month')).toMatch(/^Scope: CH1 - Chantier {2}\| {2}Monthly {2}\| {2}Closed items hidden {2}\| {2}3 items {2}\| {2}As of 2027-01-15/);
    expect(chart(f, {}, 'fr').info('month')).toMatch(/^Périmètre : CH1 - Chantier {2}\| {2}Mois {2}\| {2}Éléments clos masqués {2}\| {2}3 éléments/);
    expect(chart(f, {}, 'fr').legend.at(-1)!.name).toBe('(sans phase)');
  });

  it('R-PLN-52, C-PLN-29..33 keeps the settings of the chart in the settings the pack names, in ONE gesture', async () => {
    const f = await genericFixture();
    const services = servicesOf(f);
    expect(ganttOptions(services).settings).toEqual({ scope: 'ganttScope', scale: 'ganttScale', showClosed: 'ganttShowClosed', levels: 'ganttLevels', critical: 'ganttCritical' });
    expect(loadGanttSettings(services)).toMatchObject({ configured: false, scale: 'week', levels: ALL, critical: true });
    const before = f.ws.store.undoStack().length;
    expect(saveGanttSettings(services, { scale: 'month', showClosed: true, levels: { ...ALL, stages: false } }).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(loadGanttSettings(services)).toMatchObject({ scale: 'month', showClosed: true, levels: { ...ALL, stages: false } });
    expect(saveGanttSettings(services, { levels: { ...ALL, root: false, item: false } })).toMatchObject({ ok: false, refusal: { code: 'GANTT_LEVELS' } });
    expect(updateGanttOptions(services, { soonDays: 7 }).ok).toBe(true);
    expect(ganttOptions(services).markers.soonDays).toBe(7);
    expect(ganttOptions(services).markers.gates?.entity).toBe('gate');
  });
});

describe('gestures on the bars of a generic project', () => {
  it('F-PLN-36 moves a task by working days and proposes the dates of the tasks that follow it; one gesture', async () => {
    const f = await genericFixture();
    const services = servicesOf(f);
    const { a, b, c } = site(f);
    const plan = planDrag(services, a, 'move', 3);
    expect(plan).toMatchObject({ ok: true, value: { patch: { due: '2027-01-18' }, from: { start: '2027-01-13', end: '2027-01-15' }, to: { start: '2027-01-14', end: '2027-01-18' } } });
    if (!plan.ok) return;
    // Only what follows the task moved is proposed: the nested task of another branch keeps its date.
    expect(plan.value.downstream.map((row) => [row.itemId, row.oldDate, row.newDate, row.shift])).toEqual([[b, '2027-01-20', '2027-01-21', 1]]);
    const before = f.ws.store.undoStack().length;
    expect(applyDrag(services, plan.value, true)).toEqual({ ok: true, value: { written: 2 } });
    expect([due(f, a), due(f, b), due(f, c)]).toEqual(['2027-01-18', '2027-01-21', '2027-01-19']);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.undo().ok).toBe(true);
    expect([due(f, a), due(f, b)]).toEqual(['2027-01-15', '2027-01-20']);
  });

  it('F-PLN-36 resizes a task: the estimate follows the working days between its start and its end', async () => {
    const f = await genericFixture();
    const services = servicesOf(f);
    const { a, c } = site(f);
    expect(planDrag(services, a, 'start', -2)).toMatchObject({ ok: true, value: { patch: { estimate: 4 }, to: { start: '2027-01-11', end: '2027-01-15' } } });
    expect(planDrag(services, a, 'end', 3)).toMatchObject({ ok: true, value: { patch: { estimate: 3, due: '2027-01-18' }, to: { start: '2027-01-13', end: '2027-01-18' } } });
    // A task without estimate has a date only: its end moves, nothing else.
    expect(planDrag(services, c, 'end', 1)).toMatchObject({ ok: true, value: { to: { end: '2027-01-20' } } });
    expect(planDrag(services, a, 'move', 0)).toMatchObject({ ok: true, value: { patch: {}, downstream: [] } });
  });

  it('links two tasks by dragging: the first becomes a predecessor of the second; a loop or a link that exists is refused', async () => {
    const f = await genericFixture();
    const services = servicesOf(f);
    const { a, b, c } = site(f);
    expect(canLink(services)).toBe(true);
    expect(linkItems(services, a, a)).toMatchObject({ ok: false, refusal: { code: 'GANTT_SAME_ITEM' } });
    expect(linkItems(services, a, b)).toMatchObject({ ok: false, refusal: { code: 'GANTT_LINK_EXISTS' } });
    const loop = linkItems(services, b, a);
    expect(loop).toMatchObject({ ok: false, refusal: { code: 'GANTT_LINK_LOOP' } });
    expect(!loop.ok && services.i18n.t(`refusal.${loop.refusal.code}`, loop.refusal.params)).toBe('This link would close a loop: Chantier - Fondations already follows Chantier - Plans.');
    const before = f.ws.store.undoStack().length;
    expect(linkItems(services, a, c).ok).toBe(true);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.table('workItem').get(c)!.predecessors).toEqual([a]);
    expect(ownLinksOf(services, c)).toEqual([{ fromId: a, label: 'Chantier - Plans' }]);
    expect(chart(f).links).toContainEqual(expect.objectContaining({ from: a, to: c }));
    expect(unlinkItems(services, a, c).ok).toBe(true);
    expect(ownLinksOf(services, c)).toEqual([]);
    expect(unlinkItems(services, a, c)).toMatchObject({ ok: false, refusal: { code: 'GANTT_LINK_ABSENT' } });
  });

  it('F-PLN-35 closes a task from its row with the status that plays the role "done"', async () => {
    const f = await genericFixture();
    const services = servicesOf(f);
    const { a } = site(f);
    expect(closeItem(services, a).ok).toBe(true);
    expect(chart(f).rows.some((row) => row.itemId === a)).toBe(false);
    expect(planDrag(services, a, 'move', 1)).toMatchObject({ ok: false, refusal: { code: 'GANTT_CLOSED' } });
  });
});
