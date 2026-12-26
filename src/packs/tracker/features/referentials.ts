// The referential screens of the Tracker (Ref_Main, Ref_Manager, Ref_Parties,
// Ref_Catalog): how its reference lists are grouped, which one accepts a
// pasted list and where a new Activity Type takes its place. Data only.
import type { ReferentialOptions } from '../../../domain/referentials/options';

export const referentialsFeature: ReferentialOptions = {
  // F-CFG-01: the lists of Setup > Referentials, in the order of the menu.
  groups: [
    { id: 'parties', label: 'Projects, parts and people', entities: ['project', 'part', 'supplier', 'employee'] },
    { id: 'team', label: 'Roles', entities: ['role', 'assignment'] },
    { id: 'catalogue', label: 'Catalogue', entities: ['activityType', 'stage', 'referenceType'] },
    { id: 'templates', label: 'Templates', entities: ['milestoneTemplate', 'milestone', 'phaseTemplate', 'phaseTemplateItem'] },
  ],
  // R-CFG-09, C-CFG-55: the parts created from a pasted list, and the header words of its first line.
  paste: [{
    entity: 'part', key: 'number', text: 'description',
    keyHeaders: ['partnumber', 'partno', 'partnum', 'pn', 'number', 'itemnumber', 'itemno', 'itemnum'],
    textHeaders: ['description', 'partdescription', 'desc', 'partdesc', 'itemdescription', 'itemdesc'],
    labels: { key: 'Part Number', text: 'Part Description', noun: 'part' },
    preset: { status: 'Active' },
  }],
  // F-CFG-16: Setup > Referentials > Restore Default Stages.
  restore: ['stage'],
};

/** The wording of the Tracker over the sentences of the engine (Dom_Guide.PasteReport, Ref_Parties.CreatePartList). */
export const referentialLabels: Record<string, string> = {
  'referentials.paste.title': 'Paste a list of parts',
  'referentials.paste.resultNote': 'Parts already in the tracker are skipped and named. Lines that cannot be read are named with their number.',
  'referentials.paste.skip.deleted': '{key}: belongs to a deleted part (Setup > Restore Deleted... brings it back).',
  'referentials.paste.skip.exists': '{key}: already in the tracker.',
  // Ref_Stages.RestoreDefaults.
  'referentials.restore.confirm': 'Put back the five default project stages?\n\nThe activity types keep the stage they name: a stage that goes leaves them without one.',
  'referentials.restore.done': 'Project stages saved.',
  'refusal.LIST_NO_DELETE.supplier': 'A supplier is deactivated, not deleted: in Suppliers > All Suppliers..., select it and click Deactivate.',
  // Dom_Deleted.DeleteProjectQuestion (R-CFG-07, R-GAP-05).
  'records.deleteOne.project': "Delete the project '{key}'?",
  'records.deleteWith.project': 'It leaves every view and list, with:\n{cascade}',
  'records.deleteAlone.project': 'It leaves every view and list.',
  'records.deleteRestorable.project': 'Nothing is erased: its budget, documents, quotes, purchase orders and baselines stay in the workbook, hidden with it. Setup > Restore Deleted... brings it back.',
  // Ref_Parties.DeletePart (R-CFG-08).
  'refusal.RECORD_IN_USE.part': 'The part {title} cannot be deleted because PN Levels are still associated with it.',
  // R-CFG-03, R-CFG-12, R-CFG-17 (Ref_Projects.CheckValues, Ref_Parties, Ref_Roles.EditRole, Ref_Catalog.CheckValues): a number, a code or a name already taken.
  'refusal.DUPLICATE.project.number': "A project with Project Number '{value}' already exists.",
  'refusal.DUPLICATE.part.number': '- Part Number already exists: {stored}.',
  'refusal.DUPLICATE.supplier.number': '- Supplier Number already exists.',
  'refusal.DUPLICATE.role.code': "Role Code '{value}' already exists.",
  // R-CFG-17 (Ref_Catalog.CheckValues): what is not a number of days, a negative one or one of more than nine digits.
  ...Object.fromEntries(['INVALID_VALUE', 'ENTRY_WHOLE', 'ENTRY_NUMBER', 'ENTRY_AMBIGUOUS'].map((code) => [`refusal.${code}.activityType.defaultLeadTime`,
    'Default Lead Time must be a whole number of calendar days, zero or more. Leave it empty for no default.'])),
  'refusal.DUPLICATE.activityType.name': "The type '{twin}' already carries the name '{stored}'.",
  // R-CFG-12 (Ref_Roles.EditRole): the code of a role is shown, never typed again.
  'refusal.LOCKED_ON_EDIT.role.code': 'Role Code: {value}  (the assignments carry it)',
  // R-CFG-13 (Ref_Roles.AssignmentProblem, Dom_Roles.ScopeRefusal).
  'refusal.REQUIRED.assignment.project': 'Project Number is required: an assignment always belongs to a project, even when it names a part.',
  'refusal.REQUIRED.assignment.employee': 'Employee ID is required: a role with nobody in it is not an assignment.',
  'refusal.WORK_ROLE_SCOPE': "Role '{role}' does not accept the {level} level.",
  // R-CFG-13 (Ref_Roles.AssignmentProblem): the Transition Key of an assignment starts with its Project Number.
  'refusal.WORK_ASSIGNMENT_OTHER_LINE': 'The PN Level {key} is not one of project {above}.',
  'refusal.WORK_ROLE_SCOPE.TRANSITION': "Role '{role}' cannot be held on a PN Level.",
  'refusal.WORK_ROLE_SCOPE_IN_USE.PROJECT': "The Role Scope of '{role}' cannot become PROJECT: the role is assigned on {count} PN Level(s):\n\n{places}\n\nDelete these assignments first (Setup > Role Assignments...), or keep the scope.{deleted}",
  'refusal.WORK_ROLE_SCOPE_IN_USE.TRANSITION': "The Role Scope of '{role}' cannot become PN Level: the role is assigned on {count} project(s):\n\n{places}\n\nDelete these assignments first (Setup > Role Assignments...), or keep the scope.{deleted}",
  // R-DAT-41 (Dat_Deleted.TaskTwinProblem): a task that cannot come back.
  // R-DAT-41, R-APP-54/55 (Dat_Deleted.ParentProblem, CascadePartProblem): a PN Level never comes back on a deleted part.
  'refusal.REFERENCE_DELETED.transition': 'Its part {parentTitle} is deleted: restore the part {parentTitle} first.',
  'refusal.CASCADE_REFERENCE_DELETED.transition': 'The PN Level {projectNumber} / {partNumber} comes back with it, and its part {parentTitle} is deleted: restore the part {parentTitle} first.',
  'refusal.LIVE_TWIN.task': "The task '{title}' cannot come back: its activity already has a living task of that title.",
  // R-CFG-17, R-CFG-28 (Ref_Gates.SaveProblems): a Milestone Template projects still follow.
  'refusal.REFERENCED.milestoneTemplate': 'These templates cannot be deleted:\n\n- {title}: {count} project(s) follow it; give them another template first.',
  // R-CFG-27 (Ref_Stages.StagesProblems).
  'refusal.LAST_RECORD.stage': '- At least one stage is needed.',
};
