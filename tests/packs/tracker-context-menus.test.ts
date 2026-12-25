// The right-click menus of the planning views of the Tracker (Gnt_Menu,
// Gat_Menu, Agd_Menu): the entries the pack adds from the other subsystems
// name commands that exist - a registered command, a list window of the
// pack, a control of its ribbon - and the gestures of a line of the Agenda.
import { describe, expect, it } from 'vitest';
import { closeLineItem, lineRecordOf } from '../../src/application/agenda/agenda';
import { controlCommandId, surfaceControls, type ShellFeature } from '../../src/domain/maintenance';
import type { FormsFeature } from '../../src/domain/config/form-windows';
import { doneStatus } from '../../src/domain/work/status';
import { statusContext } from '../../src/domain/work/model';
import { contextOf } from '../../src/application/work/context';
import { trackerPack } from '../../src/packs/tracker';
import { matrixFixture } from '../application/matrix/support';

const SOURCES = import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** Every command the interface can run: those it registers by name, the list windows of the pack, the controls of its ribbon. */
const COMMANDS = new Set<string>();
for (const text of Object.values(SOURCES)) for (const found of text.matchAll(/\bid: '([a-zA-Z][\w]*(?:\.[\w]+)+)'/g)) COMMANDS.add(found[1]!);
for (const spec of (trackerPack.features.forms as FormsFeature).windows ?? []) COMMANDS.add(`window.${spec.id}`);
for (const { control } of surfaceControls((trackerPack.features.shell as ShellFeature).surface!)) COMMANDS.add(controlCommandId(control));

const menuOfView = (id: string): string[] => (trackerPack.views.find((view) => view.id === id)?.options?.menu ?? []) as string[];
const unknown = (ids: readonly string[]): string[] => ids.filter((id) => id !== '-' && !COMMANDS.has(id));

describe('the menus of the planning views of the Tracker', () => {
  it('F-PLN-35 the menu of a row of the Gantt Chart: Tasks, Suppliers..., Open Budget, Documents..., Quotes... and the four lists (Gnt_Menu)', () => {
    const menu = (trackerPack.features.gantt as { menu: string[] }).menu;
    expect(unknown(menu)).toEqual([]);
    // Task > Tasks of Activity..., PN Level > Suppliers..., Project > Open Budget, Documents > Documents... / Quotes...,
    // Lists > All Projects... / All Parts... / All PN Levels... / All Activities...
    for (const id of ['window.tasks', 'window.suppliers', 'budget.open', 'menu.Doc_References', 'menu.Doc_Quotes', 'nav.projects', 'menu.Sch_EntityPart', 'window.pnLevels', 'menu.Sch_EntityActivity']) {
      expect(menu, id).toContain(id);
    }
  });

  it('F-PLN-47 the menu of a line of the Milestones adds Open Budget and Documents... (Gat_Menu)', () => {
    expect(unknown(menuOfView('milestones'))).toEqual([]);
    expect(menuOfView('milestones')).toEqual(expect.arrayContaining(['budget.open', 'menu.Doc_References']));
  });

  it('F-PLN-57 the menu of a line of the Agenda adds Tasks of Activity... and what the project owns (Agd_Menu)', () => {
    expect(unknown(menuOfView('agenda'))).toEqual([]);
    expect(menuOfView('agenda')).toEqual(expect.arrayContaining(['window.tasks', 'budget.open']));
    // The entries of the view itself read as in the Tracker.
    const say = (key: string): string => trackerPack.labels?.[key] ?? '';
    expect([say('agenda.close'), say('agenda.openLine'), say('agenda.openProject'), say('agenda.addSub'), say('agenda.showInSchedule')])
      .toEqual(['Close Activity', 'Edit PN Level...', 'Edit Project...', 'Add Task...', 'Show in Schedule']);
  });

  it('F-PLN-57 Close Activity closes the activity of the line in one gesture; Edit PN Level... is for an activity of a PN Level only', async () => {
    const fx = await matrixFixture();
    const onLine = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id, forecastedCompletionDate: '2027-03-15' });
    const onProject = fx.activity({ type: fx.projectTypes[0]!.id, forecastedCompletionDate: '2027-04-15' });
    expect(lineRecordOf(fx.ws, onLine.id)).toEqual({ entity: 'transition', id: fx.x1.id });
    expect(lineRecordOf(fx.ws, onProject.id)).toBeUndefined();
    const before = fx.ws.store.undoStack().length;
    const closed = closeLineItem(fx.ws, onLine.id, 'Close Activity');
    expect(closed.ok).toBe(true);
    expect(fx.ws.store.undoStack().length).toBe(before + 1);
    const done = doneStatus(statusContext(contextOf(fx.ws)!));
    expect(fx.ws.store.table('activity').get(onLine.id)?.status).toBe(done);
    // A line gone since the agenda was read: refused, nothing written.
    expect(closeLineItem(fx.ws, 'nowhere', 'Close Activity').ok).toBe(false);
  });
});
