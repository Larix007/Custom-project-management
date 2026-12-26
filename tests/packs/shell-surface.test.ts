// The command surface the packs declare (Tracker ribbon, ribbon/base.xml):
// every control of the ribbon is there, in its tab, and names something that
// exists - a registered command, a view, an entity, a page. The reset plan
// and the relations of the Tracker pack against the lists of Set_Rules.
import { describe, expect, it } from 'vitest';
import {
  controlCommandId, controlTarget, relationsOf, resetPlan, isResetSetting, surfaceControls, surfaceProblems, tableClasses, visibleTabs,
  type CommandSurface, type ResetOptions, type ShellFeature,
} from '../../src/domain/maintenance';
import type { ConfigPack } from '../../src/domain/model/pack';
import { GENERIC_PACK } from '../../src/packs/generic';
import { trackerPack } from '../../src/packs/tracker';

// The commands are registered by the interface; undo and redo come from the history use cases.
const SOURCES: Record<string, string> = {
  ...(import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
  ...(import.meta.glob('../../src/application/history/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
};
/** Every command id the interface registers, read in its source. */
const COMMANDS = new Set<string>();
for (const text of Object.values(SOURCES)) for (const found of text.matchAll(/\bid: '([a-zA-Z][\w]*(?:\.[\w]+)+)'/g)) COMMANDS.add(found[1]!);
// The six calculations of dates are registered from a pattern (views/planning/commands.ts): `planning.<scope>.<mode>`.
if (Object.values(SOURCES).some((text) => text.includes('id: `planning.${scope}.${mode}`'))) {
  for (const scope of ['line', 'all']) for (const mode of ['selected', 'first', 'last']) COMMANDS.add(`planning.${scope}.${mode}`);
}
const PAGES = ['projects', 'templates', 'settings', 'dashboard', 'preferences', 'configuration', 'referentials'];

/** The controls of ribbon/base.xml of the Tracker, in the order of the file (buttons, toggles, menus). */
const RIBBON = 'Agd_OpenSheet Gnt_Show Gat_OpenSheet Smx_OpenProjectSchedule Smx_OpenPartSchedule Bmx_OpenMatrix Var_OpenVariance Sch_EntityProject Sch_EntityPart Sch_EntityTransition Sch_EntityActivity Ref_EntitySupplier Ref_EntityEmployee Bud_EntityPurchaseOrder Bud_EntityBudgetEntry Ref_EntityActivityType Ref_ProjectStages Ref_GateTemplates Ref_PhaseTemplates Ref_OpenBudget Gat_CheckTemplate App_RefreshView Doc_References Doc_ProjectReferences Doc_Quotes Imp_FromWats Imp_EceEstimate Doc_DocumentRoot Doc_ClearRoot Doc_ReferenceTypes Doc_RestoreTypes Ref_Roles Ref_Assignments Ref_ValueLists Ref_RestoreStages Set_RestoreDeleted Set_ArchiveProjects Set_ImportArchive Set_NewDataWorkbook Set_ImportV1 Set_GettingStarted Set_DemoWorkbook Set_RebuildWorkbook Set_ResetData Set_Settings Set_ScheduleColors Set_Currencies Set_ShowDataSheets Set_HideDataSheets Set_FreezePanes Set_UnfreezePanes App_About Set_Verify App_OpenLog Set_RefreshAll App_ReloadRibbon Set_DeveloperMode Sch_AddPartsActivities Sch_AddProjectActivity Sch_CreateHere Sch_EditActivity Sch_DeleteActivity Sch_CloseActivity Sch_AddTask Sch_EditTask Sch_Tasks Sch_SelectDate Sch_DatesLine Sch_UpdateDates Sch_UpdateLineFromFirst Sch_UpdateLineFromLast Sch_DatesAll Sch_UpdateWholeColumn Sch_UpdateAllFromFirst Sch_UpdateAllFromLast Sch_Dependencies Smx_ViewMenu Sch_Suppliers Sch_DeleteTransition Sch_MassUpdate App_Undo Bmx_OpenFilters Bud_AddEntry Bud_DeleteLine Bud_CloseMonth Bud_ReopenMonth Bud_Corrections Bud_StartRevision Bud_UpdateDraft Bud_ApplyRevision Bud_DiscardRevision Bud_CompareVersions Var_ShowVariance Bud_CheckOrders Bud_ProjectEvents Gnt_RefreshChart Gnt_OpenSettings Gnt_ChooseBaseline Var_RefreshVariance Var_OpenFilters Bud_VarianceCompare Var_BackToMatrix Var_ProjectEvents Var_CommentVariance Agd_OpenFilters Gat_OpenFilters Set_NewDataWorkbookBs Set_SettingsBs App_OpenLogBs App_AboutBs'.split(' ');

const shellOf = (pack: ConfigPack): ShellFeature & { reset?: ResetOptions } => pack.features.shell as ShellFeature & { reset?: ResetOptions };
const problemsOf = (pack: ConfigPack, surface: CommandSurface) => surfaceProblems(surface, {
  command: (id) => COMMANDS.has(id),
  view: (id) => pack.views.some((view) => view.id === id) || id === 'dashboard',
  entity: (key) => pack.entities.some((def) => def.key === key),
  page: (id) => PAGES.includes(id),
});

describe('command surface of the Tracker: the whole ribbon', () => {
  const surface = shellOf(trackerPack).surface!;
  const controls = surfaceControls(surface);

  it('F-APP-38 C-APP-39 every control of the ribbon is in the surface, once, in the order of the ribbon', () => {
    expect(RIBBON).toHaveLength(110);
    const ids = controls.map((placed) => placed.control.id);
    // The two menus of the Dates group only hold buttons: their items are the controls.
    expect(RIBBON.filter((id) => !ids.includes(id))).toEqual(['Sch_DatesLine', 'Sch_DatesAll']);
    expect(new Set(ids).size).toBe(ids.length);
    // The order inside the surface follows the ribbon.
    const ranks = ids.filter((id) => RIBBON.includes(id)).map((id) => RIBBON.indexOf(id));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('F-APP-06 F-APP-38 every control names something that exists: a registered command, a view, an entity or a page', () => {
    expect(COMMANDS.size).toBeGreaterThan(80);
    expect(problemsOf(trackerPack, surface)).toEqual([]);
  });

  it('F-APP-38 every control runs a command: its own, or one the shell creates for it, so that the palette and the shortcuts reach it', () => {
    for (const { control } of controls) {
      const id = controlCommandId(control);
      expect(id.length, control.id).toBeGreaterThan(0);
      if (!id.startsWith('menu.')) expect(COMMANDS.has(id), `${control.id} -> ${id}`).toBe(true);
    }
    // What Excel alone did stays in the surface, greyed, and says what replaces it.
    const replaced = controls.filter(({ control }) => controlTarget(control) === 'replaced').map(({ control }) => control.id);
    expect(replaced.sort()).toEqual(['App_ReloadRibbon', 'Set_FreezePanes', 'Set_UnfreezePanes']);
  });

  it('F-SCH-35, F-SCH-20, F-SCH-21 (Sch_Ribbon.Dispatch) Add Parts Activities and the six Update commands of the ribbon run their gesture, whatever the view shown', () => {
    const commandOf = (id: string): string | undefined => controls.find(({ control }) => control.id === id)?.control.command;
    expect(commandOf('Sch_AddPartsActivities')).toBe('matrix.batch');
    expect(['Sch_UpdateDates', 'Sch_UpdateLineFromFirst', 'Sch_UpdateLineFromLast', 'Sch_UpdateWholeColumn', 'Sch_UpdateAllFromFirst', 'Sch_UpdateAllFromLast'].map(commandOf))
      .toEqual(['planning.line.selected', 'planning.line.first', 'planning.line.last', 'planning.all.selected', 'planning.all.first', 'planning.all.last']);
  });

  it('F-APP-07 R-APP-14 the tabs of the ribbon: four permanent ones, the contextual ones in front of their views only', () => {
    expect(surface.tabs.map((tab) => tab.label).slice(0, 3)).toEqual(['Home', 'Import', 'Setup']);
    const permanent = visibleTabs(surface, undefined).map((tab) => tab.id);
    const contextual = surface.tabs.filter((tab) => tab.views).map((tab) => tab.id);
    expect(contextual.length).toBeGreaterThanOrEqual(5);
    for (const tab of surface.tabs.filter((one) => one.views)) {
      expect(permanent).not.toContain(tab.id);
      for (const view of tab.views!) {
        expect(trackerPack.views.some((candidate) => candidate.id === view), `${tab.id}: ${view}`).toBe(true);
        expect(visibleTabs(surface, view).map((one) => one.id)).toContain(tab.id);
      }
    }
    expect(visibleTabs(surface, 'gantt').map((tab) => tab.label)).toContain('Gantt');
    expect(visibleTabs(surface, 'agenda').map((tab) => tab.label)).not.toContain('Gantt');
  });

  it('C-APP-01 C-APP-02 C-APP-05 C-APP-55 the application the pack stands for and the names of its files', () => {
    const shell = shellOf(trackerPack);
    expect(shell.application).toMatchObject({ title: 'Tracker', version: '2.4.2' });
    expect(shell.files).toEqual({ suffix: '-Tracker', copySuffix: ' - Demo', blank: 'New' });
    expect(shell.settings).toEqual({ developer: 'Tracker_DeveloperMode', perf: 'Tracker_Perf' });
    // C-APP-23 C-APP-24: both are settings of the pack, false by default.
    for (const key of Object.values(shell.settings!)) expect(trackerPack.settings.find((def) => def.key === key)).toMatchObject({ kind: 'bool', default: false });
  });
});

describe('reset of the Tracker: the lists of Set_Rules', () => {
  const options = shellOf(trackerPack).reset!;
  const plan = (restore: boolean, stored: string[] = []) => resetPlan(trackerPack.entities, trackerPack.settings, stored, restore, options);

  it('R-APP-51 C-APP-51 the work tables of Set_Rules.WORK_TABLES are emptied, the log aside (kept on the device)', () => {
    // tb_projects|tb_parts|tb_suppliers|tb_transition|tb_sourcing|tb_activities|tb_tasks|tb_purchase_orders|tb_po_lines|tb_external_refs|tb_quotes|
    // tb_part_demand|tb_employees|tb_assignments|tb_budget_entries|tb_baseline_versions|tb_ece|tb_ece_activity_map|tb_schedule_baselines|
    // tb_schedule_baseline_dates|tb_activity_spread|tb_actual_corrections|tb_project_events
    expect([...plan(false).emptied].sort()).toEqual([
      'project', 'part', 'supplier', 'transition', 'sourcing', 'activity', 'task', 'purchaseOrder', 'poLine', 'externalRef', 'quote', 'partDemand', 'employee',
      'assignment', 'budgetEntry', 'baselineVersion', 'eceEntry', 'eceActivityMap', 'scheduleBaseline', 'scheduleBaselineLine', 'activitySpread', 'actualCorrection', 'projectEvent',
    ].sort());
    expect(plan(false).restored).toEqual([]);
  });

  it('R-APP-51 C-APP-52 C-APP-53 RESTORE puts the reference tables back; the value lists and the views are configuration here, the system tables are never touched', () => {
    // tb_activity_types|tb_reference_types|tb_roles|tb_project_stages|tb_milestone_templates|tb_milestone_template_milestones|tb_phase_templates|tb_phase_template_items|tb_currencies
    expect([...plan(true).restored].sort()).toEqual(['activityType', 'referenceType', 'role', 'stage', 'milestoneTemplate', 'milestone', 'phaseTemplate', 'phaseTemplateItem', 'currency'].sort());
    const classes = tableClasses(trackerPack.entities);
    for (const system of ['settingEntry', 'metaEntry']) {
      expect(classes.system).toContain(system);
      expect(plan(true).emptied).not.toContain(system);
      expect(plan(true).restored).not.toContain(system);
    }
  });

  it('R-APP-52 C-APP-54 IsResetSettingKey of Tst_Setup: Gantt, Budget, document root, Milestone project, closed months and status month are forgotten', () => {
    const forgotten = (key: string): boolean => isResetSetting(key, trackerPack.settings, options);
    expect(forgotten('Tracker_GanttScope')).toBe(true);
    expect(forgotten('Tracker_BudgetProject')).toBe(true);
    expect(forgotten('tracker_documentroot')).toBe(true);
    expect(forgotten('Tracker_ScheduleColor_Part')).toBe(false);
    expect(forgotten('Tracker_MilestoneProject')).toBe(true);
    expect(forgotten('Tracker_ActualsClosedThrough')).toBe(true);
    expect(forgotten('Tracker_VarianceStatusMonth')).toBe(true);
    expect(forgotten('Tracker_SchemaVersion')).toBe(false);
    // C-APP-54: the views and the stages hidden go with the reference lists, only when they are restored.
    expect(plan(false, ['Tracker_ScheduleView', 'Tracker_GanttScale']).forgotten).toEqual(['Tracker_GanttScale']);
    expect(plan(true, ['Tracker_ScheduleView', 'Tracker_GanttScale']).forgotten.sort()).toEqual(['Tracker_GanttScale', 'Tracker_ScheduleView']);
  });

  it('R-APP-46 C-APP-56 the 30 relations of Set_Rules.Relations are relations of the schema', () => {
    const known = relationsOf(trackerPack.entities).map((relation) => `${relation.child}>${relation.parent}`);
    const vba = [
      'transition>project', 'transition>part', 'activity>project', 'task>activity', 'budgetEntry>project', 'budgetEntry>activity', 'eceEntry>activity',
      'baselineVersion>project', 'purchaseOrder>project', 'purchaseOrder>supplier', 'externalRef>project', 'externalRef>transition', 'externalRef>referenceType',
      'assignment>employee', 'partDemand>part', 'sourcing>transition', 'sourcing>supplier', 'sourcing>quote', 'quote>transition', 'quote>supplier',
      'poLine>purchaseOrder', 'poLine>transition', 'milestone>milestoneTemplate', 'phaseTemplateItem>phaseTemplate', 'activitySpread>activity', 'activitySpread>project',
      'actualCorrection>project', 'projectEvent>project', 'eceActivityMap>activityType',
    ];
    expect(vba.filter((relation) => !known.includes(relation))).toEqual([]);
    // tb_activities|Part ID|tb_parts: an activity cites its PN Level here, which cites the part.
    expect(known).toContain('activity>transition');
  });
});

describe('command surface of the generic pack', () => {
  const surface = shellOf(GENERIC_PACK).surface!;

  it('F-APP-38 a small surface, whose every control names something that exists', () => {
    expect(surfaceControls(surface).length).toBeGreaterThan(15);
    expect(problemsOf(GENERIC_PACK, surface)).toEqual([]);
  });

  it('C-APP-23 C-APP-24 the developer mode and the durations are settings of the user, off by default', () => {
    for (const key of ['shell.developerMode', 'shell.perfLog']) expect(GENERIC_PACK.settings.find((def) => def.key === key)).toMatchObject({ kind: 'bool', scope: 'user', default: false });
  });
});
