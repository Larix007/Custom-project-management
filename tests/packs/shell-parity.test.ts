// Parity of the Tracker pack with the constants of the shell of the Tracker
// (inventory 10): the delivered data stands where the ten data updates left
// it, the settings keep their keys, the ribbon reaches the commands of the
// maintenance, and the shortcuts of the Tracker are delivered.
import { describe, expect, it } from 'vitest';
import { controlLabel, surfaceControls, type ShellFeature } from '../../src/domain/maintenance';
import { trackerPack } from '../../src/packs/tracker';
import { seeds, TRACKER_DATA_UPDATE_LEVEL, typeRenames, ESYNC_TEMPLATE_NAME } from '../../src/packs/tracker/seeds';

type Row = Record<string, unknown>;
const rows = (entity: string): Row[] => (seeds[entity] ?? []) as Row[];
const byId = (entity: string, id: string): Row | undefined => rows(entity).find((row) => row.id === id);
const surface = (trackerPack.features.shell as ShellFeature).surface!;
const control = (id: string) => surfaceControls(surface).find((placed) => placed.control.id === id)?.control;
const setting = (key: string) => trackerPack.settings.find((def) => def.key === key);

const SOURCES: Record<string, string> = {
  ...(import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
  ...(import.meta.glob('../../src/application/history/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
};
/** The delivered shortcut of each command, read where the commands are declared. */
const SHORTCUTS = new Map<string, string>();
for (const text of Object.values(SOURCES)) {
  // The shortcut follows the id in the same declaration, on its line or a few lines below.
  for (const found of text.matchAll(/\bid: '([\w.:]+)',(?:(?!\bid: ')[\s\S]){0,500}?\bshortcut: '([^']+)'/g)) SHORTCUTS.set(found[1]!, found[2]!);
}

describe('the delivered data is the Tracker after its ten data updates (Set_DataUpdates)', () => {
  it('C-APP-50 the level of the delivered data is the last update of the Tracker: 10', () => {
    expect(TRACKER_DATA_UPDATE_LEVEL).toBe(10);
  });

  it('C-APP-40 update 1: the types Transition Project Request and FAIR Validation, and the eSync phase template', () => {
    expect(byId('activityType', 'INIT_TRANSITION_REQUEST')).toBeDefined();
    expect(byId('activityType', 'SUBSTANTIATION_FAIR_VALIDATION')).toBeDefined();
    expect(rows('phaseTemplate').map((row) => row.name)).toEqual([ESYNC_TEMPLATE_NAME]);
    expect(ESYNC_TEMPLATE_NAME).toBe('eSync');
  });

  it('C-APP-41 C-APP-42 updates 2 and 3: five stages, Execution (S03) retired, every type on a delivered stage', () => {
    expect(rows('stage').map((row) => row.id)).toEqual(['S01', 'S02', 'S04', 'S05', 'S06']);
    expect(byId('stage', 'S02')?.name).toBe('Project Launch');
    const stages = new Set(rows('stage').map((row) => row.id));
    expect(rows('activityType').filter((row) => !stages.has(row.stage))).toEqual([]);
  });

  it('C-APP-43 update 4: the currencies USD (rate 1) and CAD (no rate)', () => {
    expect(rows('currency')).toEqual([{ id: 'USD', rate: '1' }, { id: 'CAD' }]);
  });

  it('C-APP-44 update 5: the revised eSync list - the types carry their new names, Quote Received and NRE are delivered', () => {
    for (const rename of typeRenames) expect(byId('activityType', rename.code)?.name, rename.code).toBe(rename.to);
    expect(typeRenames.length).toBeGreaterThan(0);
    expect(byId('activityType', 'INIT_QUOTE_RECEIVED')?.name).toBe('Quote Received');
    expect(byId('activityType', 'DEV_NRE')?.name).toBe('NRE');
    expect(rows('phaseTemplateItem').length).toBeGreaterThan(0);
  });

  it('C-APP-45 C-APP-48 updates 6 and 9: "Post-Gate C - Project Closing" is a project Milestone, left without Closing Activity by the later update', () => {
    const closing = rows('milestone').find((row) => row.name === 'Post-Gate C - Project Closing');
    expect(closing).toMatchObject({ level: 'PROJECT', requiredTypes: [] });
    expect(closing?.closingType).toBeUndefined();
    // The transition Milestone beside it closes with SAP Parameters Change.
    expect(rows('milestone').find((row) => row.name === 'Post-Gate C - Transition Completed')?.closingType).toBe('TAKEOVER_SAPPC');
  });

  it('C-APP-46 update 7: the document type RFA apart from QN', () => {
    expect(byId('referenceType', 'RFA')).toMatchObject({ name: 'RFA', scope: 'TRANSITION', phase: 'Executing', sortOrder: 535 });
    expect(byId('referenceType', 'RFA')?.formNumber ?? '').toBe('');
    expect(byId('referenceType', 'QN')?.name).toBe('QN');
  });

  it('C-APP-47 update 8: CRAM/CR Approval and Gate B Completion are project steps', () => {
    expect(byId('activityType', 'LAUNCH_CRAM_CR_APPRO')).toMatchObject({ name: 'CRAM/CR Approval', level: 'PROJECT' });
    expect(byId('activityType', 'LAUNCH_GATE_B')).toMatchObject({ level: 'PROJECT' });
  });

  it('C-APP-49 update 10: no default task list is delivered with a type', () => {
    expect(rows('activityType').filter((row) => 'taskTemplate' in row || 'tasks' in row)).toEqual([]);
    expect(seeds.task).toBeUndefined();
  });
});

describe('the settings of the Tracker keep their names (Set_Rules)', () => {
  it('C-APP-60 every setting of the pack is stored under the prefix "Tracker_"', () => {
    expect(trackerPack.settings.length).toBe(50);
    expect(trackerPack.settings.filter((def) => !def.key.startsWith('Tracker_')).map((def) => def.key)).toEqual([]);
  });

  it('C-APP-61 five families of Schedule columns, one delivered header colour: #305496 (9851952)', () => {
    const families = ['Project', 'Part', 'Transition', 'Supplier', 'Computed'];
    expect(trackerPack.settings.filter((def) => def.key.startsWith('Tracker_ScheduleColor_')).map((def) => def.key)).toEqual(families.map((family) => `Tracker_ScheduleColor_${family}`));
    for (const family of families) expect(setting(`Tracker_ScheduleColor_${family}`)?.default, family).toBe('#305496');
    expect(0x30 + (0x54 << 8) + (0x96 << 16)).toBe(9851952);
  });

  it('C-APP-73 the parameters "Settings..." names: header colours, fixed columns, variance alerts (30 000 and 10 %), durations in the log', () => {
    expect(setting('Tracker_ScheduleFixedColumns')).toBeDefined();
    expect(setting('Tracker_ProjectScheduleFixedColumns')).toBeDefined();
    expect(setting('Tracker_VarianceAlertPercent')?.default).toBe(10);
    expect(setting('Tracker_VarianceAlertAmount')).toBeDefined();
    expect(setting('Tracker_Perf')).toMatchObject({ kind: 'bool', default: false });
  });
});

describe('the ribbon reaches the maintenance', () => {
  it('F-APP-06 C-APP-71 Home > Navigate opens the seven views of the Tracker, each a view of the pack', () => {
    const navigate = surface.tabs.find((tab) => tab.id === 'TabHome')!.groups.find((group) => group.id === 'grpNavigate')!;
    expect(navigate.controls.flatMap((item) => (item === '-' ? [] : [[item.label, item.view]]))).toEqual([
      ['Agenda', 'agenda'], ['Gantt Chart', 'gantt'], ['Milestones', 'milestones'], ['Project Schedule', 'projectSchedule'],
      ['PN Level Schedule', 'pnSchedule'], ['Budget', 'budget'], ['Variance', 'budgetVariance'],
    ]);
    const views = new Map(trackerPack.views.map((view) => [view.id, view.label]));
    // The names of the seven view sheets of the Tracker (Set_Rules.ViewSheetOrder).
    expect(['projectSchedule', 'pnSchedule', 'budget', 'agenda', 'gantt', 'milestones', 'budgetVariance'].map((id) => views.get(id))).toEqual(
      ['Project Schedule', 'PN Level Schedule', 'Budget', 'Agenda', 'Gantt Chart', 'Milestones', 'Budget Variance'],
    );
  });

  it('F-APP-08 C-APP-72 the Refresh button is named after the view in front, as App_Ribbon.RefreshLabelOf names it', () => {
    const refresh = control('App_RefreshView')!;
    const label = (id: string): string => controlLabel(refresh, trackerPack.views.find((view) => view.id === id)?.label, id);
    expect(['projectSchedule', 'pnSchedule', 'agenda', 'gantt', 'milestones', 'budget', 'budgetVariance'].map(label)).toEqual([
      'Refresh Schedule', 'Refresh Schedule', 'Refresh Agenda', 'Refresh Gantt', 'Refresh Milestones', 'Refresh Budget', 'Refresh Variance',
    ]);
    // Elsewhere: "Refresh" alone.
    expect(controlLabel(refresh, undefined)).toBe('Refresh');
  });

  it('F-APP-16 F-APP-15 C-APP-24 Development Mode is the toggle of a setting of the user; the data sheets open behind it', () => {
    expect(control('Set_DeveloperMode')).toMatchObject({ label: 'Development Mode', command: 'maintenance.developer' });
    expect(control('Set_ShowDataSheets')).toMatchObject({ command: 'maintenance.inspector' });
    expect(control('Set_HideDataSheets')).toMatchObject({ command: 'maintenance.inspectorClose' });
    expect((trackerPack.features.shell as ShellFeature).settings?.developer).toBe('Tracker_DeveloperMode');
    expect(setting('Tracker_DeveloperMode')).toMatchObject({ kind: 'bool', default: false, scope: 'user' });
  });

  it('F-APP-21 Setup > Referentials > Restore Deleted... opens the list of what was deleted', () => {
    expect(control('Set_RestoreDeleted')).toMatchObject({ label: 'Restore Deleted...', command: 'nav.restore' });
    expect(SOURCES['../../src/ui/shell/commands.ts']).toContain("id: 'nav.restore'");
  });
});

describe('keyboard shortcuts (App_Undo.UNDO_KEY, ui-standard § 6)', () => {
  it('F-APP-39 Ctrl+Z undoes the last gesture, Ctrl+S hands the workspace as a file; the shell adds its own, all assignable', () => {
    expect(SHORTCUTS.get('core.undo')).toBe('Ctrl+Z');
    expect(SHORTCUTS.get('workspace.saveCopy')).toBe('Ctrl+S');
    expect(SHORTCUTS.get('shell.palette')).toBe('Ctrl+K');
    expect(SHORTCUTS.get('maintenance.keys')).toBe('Ctrl+/');
    expect(SHORTCUTS.get('shell.menu')).toBe('Alt+M');
    // No two commands are delivered with the same shortcut, the commands of one view aside.
    const seen = new Map<string, string[]>();
    for (const [id, keys] of SHORTCUTS) seen.set(keys, [...(seen.get(keys) ?? []), id]);
    const shared = Array.from(seen.entries()).filter(([, ids]) => new Set(ids.map((id) => id.replace(/^create:project$/, 'project.create'))).size > 1);
    expect(shared.filter(([keys]) => ['Ctrl+Z', 'Ctrl+S', 'Ctrl+K', 'Ctrl+P', 'Ctrl+/', 'Alt+M'].includes(keys))).toEqual([]);
  });
});
