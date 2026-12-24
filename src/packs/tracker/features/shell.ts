// What the Tracker says of the shell (`features.shell`): its ribbon as a
// command surface — the tabs, groups, controls and labels of ribbon/base.xml
// in their order (F-APP-38, C-APP-39) —, its name and version (C-APP-01 to
// C-APP-03), the names of its files (C-APP-05, C-APP-55), the settings the
// shell reads (C-APP-23, C-APP-24) and what Reset empties beside the class of
// the tables (R-APP-51, R-APP-52, C-APP-51 to C-APP-54).
import type { ResetOptions } from '../../../domain/maintenance/reset';
import type { CommandSurface, ShellFeature, SurfaceControl, SurfaceGroup } from '../../../domain/maintenance/surface';
import type { VerifyBounds } from '../../../domain/maintenance/integrity';

type Target = Omit<SurfaceControl, 'id' | 'label'>;
const c = (id: string, label: string, target: Target): SurfaceControl => ({ id, label, ...target });
const big = (id: string, label: string, target: Target): SurfaceControl => ({ id, label, large: true, ...target });
const group = (id: string, label: string, controls: (SurfaceControl | '-')[]): SurfaceGroup => ({ id, label, controls });
const SCHEDULES = ['projectSchedule', 'pnSchedule'];
const IN_SCHEDULE = 'Opens the Schedule: the gesture is in the menu of the cell it applies to (right-click) and in the toolbar.';
const PENDING_IMPORT = 'Opens the import wizard: choose the profile of the file (WATS, ECE estimate, Tracker v1 workbook).';
const EXCEL_ONLY = 'Excel only: the tables of this application keep their header and first columns in sight by themselves (Columns... freezes more).';

/** App_Ribbon.RefreshLabelOf (C-APP-72): the two Schedules are "Schedule", the others drop what follows their first word. */
const REFRESH_NAMES: Record<string, string> = {
  projectSchedule: 'Schedule', pnSchedule: 'Schedule', agenda: 'Agenda', gantt: 'Gantt', milestones: 'Milestones', budget: 'Budget', budgetVariance: 'Variance',
};

export const trackerSurface: CommandSurface = {
  tabs: [
    {
      id: 'TabHome', label: 'Home',
      groups: [
        group('grpNavigate', 'Navigate', [
          big('Agd_OpenSheet', 'Agenda', { view: 'agenda' }),
          big('Gnt_Show', 'Gantt Chart', { view: 'gantt' }),
          big('Gat_OpenSheet', 'Milestones', { view: 'milestones' }),
          big('Smx_OpenProjectSchedule', 'Project Schedule', { view: 'projectSchedule' }),
          big('Smx_OpenPartSchedule', 'PN Level Schedule', { view: 'pnSchedule' }),
          big('Bmx_OpenMatrix', 'Budget', { view: 'budget' }),
          big('Var_OpenVariance', 'Variance', { view: 'budgetVariance' }),
        ]),
        group('grpData', 'Data', [
          c('Sch_EntityProject', 'Projects', { list: 'project' }),
          c('Sch_EntityPart', 'Parts', { list: 'part' }),
          c('Sch_EntityTransition', 'PN Levels', { list: 'transition' }),
          c('Sch_EntityActivity', 'Activities', { list: 'activity' }),
          c('Ref_EntitySupplier', 'Suppliers', { list: 'supplier' }),
          c('Ref_EntityEmployee', 'Employees', { list: 'employee' }),
          c('Bud_EntityPurchaseOrder', 'Purchase Orders', { list: 'purchaseOrder' }),
          c('Bud_EntityBudgetEntry', 'Budget Entries', { list: 'budgetEntry', hint: 'Read-only: the budget is written from the Budget view.' }),
          c('Ref_EntityActivityType', 'Activity Types', { list: 'activityType' }),
          c('Ref_ProjectStages', 'Project Stages', { list: 'stage' }),
          c('Ref_GateTemplates', 'Milestone Templates', { command: 'checkpoints.templates' }),
          c('Ref_PhaseTemplates', 'Phase Templates', { list: 'phaseTemplate' }),
          c('Ref_OpenBudget', 'Open Budget...', { command: 'budget.open' }),
          c('Gat_CheckTemplate', 'Check Milestone Template...', { list: 'milestone', hint: 'The Milestones of the templates, with their closing and required activities.' }),
        ]),
        group('grpView', 'View', [
          big('App_RefreshView', 'Refresh', { command: 'maintenance.refreshView', dynamicLabel: 'Refresh {view}', viewNames: REFRESH_NAMES }),
        ]),
        group('grpDocuments', 'Documents', [
          c('Doc_References', 'Documents...', { list: 'externalRef' }),
          c('Doc_ProjectReferences', 'Project Documents...', { list: 'externalRef', hint: 'The documents of the project in front.' }),
          c('Doc_Quotes', 'Quotes...', { list: 'quote' }),
        ]),
      ],
    },
    {
      id: 'tabImport', label: 'Import',
      groups: [
        group('grpFromExcel', 'From Excel', [
          big('Imp_FromWats', 'From WATS', { command: 'imports.open', args: { profile: 'wats' }, hint: PENDING_IMPORT }),
          big('Imp_EceEstimate', 'ECE Estimate', { command: 'imports.open', args: { profile: 'ece' }, hint: PENDING_IMPORT }),
        ]),
      ],
    },
    {
      id: 'tabSetup', label: 'Setup',
      groups: [
        group('grpSetDocuments', 'Documents', [
          big('Doc_DocumentRoot', 'Document Root...', { command: 'documents.library', hint: 'The files of the documents are kept in the library of this device, with its limits.' }),
          c('Doc_ClearRoot', 'Forget Document Root', { command: 'maintenance.forgetSetting', args: { key: 'Tracker_DocumentRoot' } }),
          c('Doc_ReferenceTypes', 'Document Types...', { list: 'referenceType' }),
          c('Doc_RestoreTypes', 'Restore Default Document Types', { command: 'documents.restoreTypes' }),
        ]),
        group('grpSetReferentials', 'Referentials', [
          big('Ref_Roles', 'Roles...', { list: 'role' }),
          c('Ref_Assignments', 'Role Assignments...', { list: 'assignment' }),
          c('Ref_ValueLists', 'Value Lists...', { page: 'configuration', section: 'lists' }),
          c('Ref_RestoreStages', 'Restore Default Stages', { command: 'referentials.restore', args: { entity: 'stage' } }),
          c('Set_RestoreDeleted', 'Restore Deleted...', { command: 'nav.restore' }),
          c('Set_ArchiveProjects', 'Archive Projects...', { command: 'archive.archive' }),
          c('Set_ImportArchive', 'Import Archive...', { command: 'archive.import' }),
        ]),
        group('grpSetWorkbook', 'Data Workbook', [
          big('Set_NewDataWorkbook', 'New Data Workbook', { command: 'workspace.new' }),
          big('Set_ImportV1', 'Import Tracker v1', { command: 'archive.workbook' }),
          c('Set_GettingStarted', 'Getting Started...', { command: 'guide.open' }),
          c('Set_DemoWorkbook', 'Demo Workbook', { command: 'workspace.demo' }),
          c('Set_RebuildWorkbook', 'Rebuild Workbook', { command: 'maintenance.rebuild' }),
          c('Set_ResetData', 'Reset Workbook Data...', { command: 'workspace.reset' }),
        ]),
        group('grpSetSettings', 'Settings', [
          big('Set_Settings', 'Settings...', { command: 'nav.settings' }),
          c('Set_ScheduleColors', 'Schedule Colors...', { page: 'preferences', hint: 'The header colour of each family of fixed columns is a setting of each user.' }),
          c('Set_Currencies', 'Currencies...', { command: 'budget.currencies' }),
        ]),
        group('grpSetDisplay', 'Display', [
          c('Set_ShowDataSheets', 'Show Data Sheets', { command: 'maintenance.inspector' }),
          c('Set_HideDataSheets', 'Hide Data Sheets', { command: 'maintenance.inspectorClose' }),
          '-',
          c('Set_FreezePanes', 'Freeze Panes', { replacedBy: EXCEL_ONLY }),
          c('Set_UnfreezePanes', 'Unfreeze Panes', { replacedBy: EXCEL_ONLY }),
        ]),
        group('grpSetTracker', 'Tracker', [
          big('App_About', 'About', { command: 'maintenance.about' }),
          c('Set_Verify', 'Verify Installation', { command: 'maintenance.verify' }),
          c('App_OpenLog', 'Open Log', { command: 'maintenance.log' }),
          '-',
          c('Set_RefreshAll', 'Rebuild Interface', { command: 'maintenance.refreshAll' }),
          c('App_ReloadRibbon', 'Refresh Ribbon', { replacedBy: 'Excel only: this menu is drawn from the command registry each time it opens; nothing has to be reloaded.' }),
          c('Set_DeveloperMode', 'Development Mode', { command: 'maintenance.developer' }),
        ]),
      ],
    },
    {
      id: 'tabSchedule', label: 'Schedule', views: SCHEDULES,
      groups: [
        group('grpScheduleActivity', 'Activity', [
          big('Sch_AddPartsActivities', 'Add Parts Activities', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          big('Sch_AddProjectActivity', 'Add Project Activity', { view: 'projectSchedule', hint: IN_SCHEDULE }),
          c('Sch_CreateHere', 'Create Here', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_EditActivity', 'Edit Activity', { command: 'record.edit' }),
          c('Sch_DeleteActivity', 'Delete Activity', { command: 'record.delete' }),
          c('Sch_CloseActivity', 'Close Activity', { view: 'pnSchedule', hint: IN_SCHEDULE }),
        ]),
        group('grpScheduleTask', 'Task', [
          c('Sch_AddTask', 'Add Task...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_EditTask', 'Edit Task...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_Tasks', 'Tasks...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
        ]),
        group('grpScheduleDates', 'Dates', [
          big('Sch_SelectDate', 'Select Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateDates', 'Update Line: From Selected Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateLineFromFirst', 'Update Line: From First Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateLineFromLast', 'Update Line: From Last Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateWholeColumn', 'Update All: From Selected Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateAllFromFirst', 'Update All: From First Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_UpdateAllFromLast', 'Update All: From Last Date...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_Dependencies', 'Dependencies...', { command: 'work.predecessors' }),
        ]),
        group('grpScheduleView', 'View', [big('Smx_ViewMenu', 'View', { view: 'pnSchedule', hint: 'In the Schedule: the View menu of its toolbar.' })]),
        group('grpScheduleTransition', 'PN Level', [
          c('Sch_Suppliers', 'Suppliers...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          c('Sch_DeleteTransition', 'Delete PN Level', { view: 'pnSchedule', hint: IN_SCHEDULE }),
        ]),
        group('grpScheduleUpdate', 'Update', [
          big('Sch_MassUpdate', 'Mass Update...', { view: 'pnSchedule', hint: IN_SCHEDULE }),
          big('App_Undo', 'Undo', { command: 'core.undo' }),
        ]),
      ],
    },
    {
      id: 'tabBudget', label: 'Budget', views: ['budget'],
      groups: [
        group('grpBudgetView', 'View', [big('Bmx_OpenFilters', 'Budget Filters...', { view: 'budget', hint: 'In the Budget: the filters of its toolbar.' })]),
        group('grpBudgetEntries', 'Entries', [
          big('Bud_AddEntry', 'Add Entry', { command: 'budget.entry' }),
          big('Bud_DeleteLine', 'Delete Line', { view: 'budget', hint: 'In the Budget: select the line, then Delete.' }),
          c('Bud_CloseMonth', 'Close Month...', { command: 'budget.periods', args: { action: 'close' } }),
          c('Bud_ReopenMonth', 'Reopen Month...', { command: 'budget.periods', args: { action: 'reopen' } }),
          c('Bud_Corrections', 'Corrections...', { command: 'budget.corrections' }),
        ]),
        group('grpBudgetBaseline', 'Baseline', [
          c('Bud_StartRevision', 'Start Revision', { command: 'budget.versions', args: { action: 'start' } }),
          c('Bud_UpdateDraft', 'Update Draft from Forecast', { command: 'budget.versions', args: { action: 'update' } }),
          c('Bud_ApplyRevision', 'Apply Revision', { command: 'budget.versions', args: { action: 'apply' } }),
          c('Bud_DiscardRevision', 'Discard Revision', { command: 'budget.versions', args: { action: 'discard' } }),
          c('Bud_CompareVersions', 'Compare Versions', { command: 'budget.versions.compare' }),
        ]),
        group('grpBudgetTools', 'Tools', [
          big('Var_ShowVariance', 'Show Variance', { command: 'variance.open' }),
          c('Bud_CheckOrders', 'Check Orders', { command: 'budget.orders.check' }),
          c('Bud_ProjectEvents', 'Project Events...', { command: 'variance.events' }),
        ]),
      ],
    },
    {
      id: 'tabGantt', label: 'Gantt', views: ['gantt'],
      groups: [
        group('grpGanttActions', 'Gantt', [
          big('Gnt_RefreshChart', 'Refresh Gantt', { command: 'maintenance.refreshView', args: { view: 'gantt' } }),
          big('Gnt_OpenSettings', 'Gantt Settings...', { command: 'gantt.open' }),
          big('Gnt_ChooseBaseline', 'Baseline...', { command: 'planning.baseline.list' }),
        ]),
      ],
    },
    {
      id: 'tabVariance', label: 'Variance', views: ['budgetVariance'],
      groups: [
        group('grpVarianceActions', 'Variance', [
          big('Var_RefreshVariance', 'Refresh Variance', { command: 'maintenance.refreshView', args: { view: 'budgetVariance' } }),
          big('Var_OpenFilters', 'Variance Filters...', { command: 'variance.filters' }),
          big('Bud_VarianceCompare', 'Compare Versions', { command: 'budget.versions.compare', args: { from: 'variance' } }),
          big('Var_BackToMatrix', 'Back to Budget', { view: 'budget' }),
          big('Var_ProjectEvents', 'Project Events...', { command: 'variance.events', args: { from: 'variance' } }),
          big('Var_CommentVariance', 'Comment Variance...', { view: 'budgetVariance', hint: 'In the Variance: the comment cell of the line.' }),
        ]),
      ],
    },
    { id: 'tabAgenda', label: 'Agenda', views: ['agenda'], groups: [group('grpAgendaView', 'View', [c('Agd_OpenFilters', 'Agenda Filters...', { view: 'agenda', hint: 'In the Agenda: the filters of its toolbar.' })])] },
    {
      id: 'tabMilestones', label: 'Milestones', views: ['milestones'],
      groups: [group('grpMilestonesView', 'View', [c('Gat_OpenFilters', 'Milestone Filters...', { view: 'milestones', hint: 'In the Milestones: the filters of its toolbar.' })])],
    },
    {
      // File > Tracker (Backstage): the three commands of the add-in itself.
      id: 'App_Backstage', label: 'Tracker',
      groups: [
        group('grpAppBsWorkbook', 'Data Workbook', [big('Set_NewDataWorkbookBs', 'New Data Workbook', { command: 'workspace.new', args: { from: 'backstage' } })]),
        group('grpAppBsHelp', 'Add-in', [
          c('Set_SettingsBs', 'Settings...', { command: 'nav.settings', args: { from: 'backstage' } }),
          c('App_OpenLogBs', 'Open Log', { command: 'maintenance.log', args: { from: 'backstage' } }),
          c('App_AboutBs', 'About', { command: 'maintenance.about', args: { from: 'backstage' } }),
        ]),
      ],
    },
  ],
};

/** Parts, suppliers, employees, yearly demand and the ECE mapping are work data of the Tracker (Set_Rules.WORK_TABLES). */
export const trackerReset: ResetOptions = {
  alsoEmptied: ['part', 'supplier', 'employee', 'partDemand', 'eceActivityMap'],
  forgetPrefixes: ['Tracker_Gantt', 'Tracker_Budget'],
  forgetKeys: ['Tracker_DocumentRoot', 'Tracker_MilestoneProject', 'Tracker_ActualsClosedThrough', 'Tracker_VarianceStatusMonth'],
  forgetOnRestore: [
    'Tracker_ScheduleView', 'Tracker_ProjectScheduleView', 'Tracker_ScheduleHiddenStages', 'Tracker_ProjectScheduleHiddenStages',
    'Tracker_DefaultCurrency', 'Tracker_PredecessorsSeeded',
  ],
};

/** Set_Verify: 5 examples per problem, 25 problems, 10 notes (C-APP-57). */
export const trackerVerifyBounds: VerifyBounds = { examples: 5, problems: 25, notes: 10 };

export interface TrackerShellFeature extends ShellFeature {
  reset: ResetOptions;
  verify: VerifyBounds;
}

export const shellFeature: TrackerShellFeature = {
  surface: trackerSurface,
  application: { title: 'Tracker', version: '2.4.2' },
  files: { suffix: '-Tracker', copySuffix: ' - Demo', blank: 'New' },
  settings: { developer: 'Tracker_DeveloperMode', perf: 'Tracker_Perf' },
  reset: trackerReset,
  verify: trackerVerifyBounds,
};
