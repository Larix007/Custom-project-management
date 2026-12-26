// The exact wording of the Tracker for the shell (labels of the pack, i18n
// keys of the engine): the names of its ribbon commands, the report of Verify
// (Set_Verify), of Rebuild Workbook and of Reset Workbook Data
// (Set_Maintenance), the log window (App_Log), the error report (App_Errors),
// the notice of a newer version (App_Updates) and the read-only reasons of
// the opening (Dat_Migrations, R-GAP-01, R-GAP-02; App_Main, R-APP-10).

export const shellLabels: Record<string, string> = {
  'maintenance.cmd.verify': 'Verify Installation',
  'maintenance.cmd.rebuild': 'Rebuild Workbook',
  'maintenance.cmd.refreshAll': 'Rebuild Interface',
  'maintenance.cmd.refreshView': 'Refresh',
  'maintenance.cmd.log': 'Open Log',
  'maintenance.cmd.about': 'About',
  'maintenance.cmd.developer': 'Development Mode',
  'maintenance.cmd.inspector': 'Show Data Sheets',
  'maintenance.cmd.inspectorClose': 'Hide Data Sheets',
  'maintenance.cmd.reset': 'Reset Workbook Data...',
  'shell.loadDemo': 'Demo Workbook',
  // The groups of the settings, by their key (settings.ts).
  'settings.group.agenda': 'Agenda',
  'settings.group.budget': 'Budget',
  'settings.group.currencies': 'Currencies',
  'settings.group.developer': 'Developer',
  'settings.group.documents': 'Documents',
  'settings.group.gantt': 'Gantt Chart',
  'settings.group.milestones': 'Milestones',
  'settings.group.schedule': 'Schedule',
  'settings.group.technical': 'Technical',
  'settings.group.variance': 'Budget Variance',

  'maintenance.verify.title': 'Verify',
  'maintenance.verify.complete': 'Verification complete. All the expected sheets, tables and columns are in place, no key is duplicated and no reference is orphaned.',
  'maintenance.verify.found': 'Verification found {count} problem(s):',
  'maintenance.verify.more': '... and {count} more',
  'maintenance.verify.readOnly': 'The workbook is read-only: it is checked, not upgraded.',
  'maintenance.verify.f.unknownFields': '{table}: column(s) outside the schema, kept and ignored: {fields}.',
  'maintenance.verify.f.duplicateId': '{table}: {count} duplicated {key} ({examples}).',
  'maintenance.verify.f.blankId': '{table}: {count} row(s) without {key}.',
  'maintenance.verify.f.orphans': '{table}.{field}: {count} row(s) cite a missing {parent} ({examples}).',
  'maintenance.verify.f.pendingUpdates': 'Data updates: this tracker received {done} of {last}; the next writable opening, or {rebuild}, adds the missing delivered data.',
  'maintenance.verify.f.noSchema': 'tb_meta has no schema_version.',
  'maintenance.verify.f.schemaDiffers': 'Schema version {stored} in the workbook, {engine} in the add-in.',

  'maintenance.rebuild.title': 'Rebuild Workbook',
  'maintenance.rebuild.nothing': 'Data: nothing to repair.',
  'maintenance.rebuild.views': 'Views refreshed: {views}.',

  'maintenance.reset.title': 'Reset Workbook Data',
  'maintenance.reset.erased': 'Work data erased: {count} row(s) - projects, parts, suppliers, PN Levels, activities, tasks, purchase orders, documents, budget, baselines and ECE.',
  'maintenance.reset.forgotten': 'Settings forgotten: {count} (Gantt, Budget, Milestones, closed months, Variance month, document root; no file is deleted).',
  'maintenance.reset.kept': 'Reference lists kept as they are.',
  'maintenance.reset.restored': 'Reference lists restored to the delivered values (value lists, Milestone templates and document types are written when first opened).',
  'maintenance.reset.question': 'What should happen to the reference lists -- activity types, document types, roles, value lists, project stages, Milestone templates?\n\nKEEP them as they are, including the rows you added.\n\nRESTORE them to the values shipped with the tool.\n\nCANCEL: stop here, changing nothing.',
  'maintenance.copy.same': 'The demo copy must be another file than your working file: nothing was touched.\n\nRun the command again and choose another name.',

  'maintenance.log.title': 'Tracker log',
  'maintenance.log.header': 'Last {count} lines of {name} ({size} KB)',
  'maintenance.log.older': 'Older lines: {name}.old',
  'maintenance.log.empty': '(the log is empty)',
  'maintenance.log.noLine': '(no complete line to show)',
  'maintenance.log.end': '-- end of log -- file: {name}',
  'maintenance.log.opened': 'Log opened by the user',

  'maintenance.error.wrong': 'Something went wrong in {source}.',
  'maintenance.error.code': '(error {code})',

  'maintenance.update.title': 'New version available',
  'maintenance.update.available': '{title} {version} ({build}) is available: save your work, then open the tracker with the new application file.',
  'maintenance.update.readOnlyUntil': 'Until you do, a tracker already updated by this version opens read-only.',


  // The delivered data corrected at the opening (Set_DataUpdates.AddedSummary, SayWarnings; Set_ESyncUpdate.RenameTypes).
  'update.summary': 'Tracker data updated: {labels}.',
  'update.warnings.title': 'Tracker data updated',
  'update.warnings': "The update of this tracker's data reports:\n\n{lines}\n\nThe whole report is in the log (Setup > Maintenance > Open Log).",
  'update.typeName.done': '{count} activity type(s) renamed as in the eSync list',
  'update.typeName.kept': 'activity type {from} kept (named by the team)',
  'update.typeName.refused': 'activity type {from} not renamed ({reason})',
  'update.typeName.taken': 'the name is that of the type {holder}',

  // The opening (Dat_Migrations.TooOldMessage, NewerMessage; R-GAP-01), said for an application that is one file opened in a browser (R-DAT-14):
  // there is no Excel to close and no %TEMP% log to send.
  'open.tooOld': 'This tracker was updated by a newer version of the application (tracker schema {stored}, it needs schema {min} or later; this version is schema {engine}), so it is open read-only.\n\nOpen it with the new version of the application file (index.html): ask the tracker owner for it.',
  'open.newer': 'This tracker was updated by a newer version of the application (tracker schema {stored}, this version is schema {engine}): you can keep working.\n\nWhen convenient, open it with the new version of the application file (index.html): ask the tracker owner for it.',
  // The conversion at the opening (R-GAP-02).
  'open.converted': 'This tracker was updated to this version of the application. Anyone who opens a copy of it needs this version of the application file (index.html), or a later one.',
  'open.convertedCopy': 'A copy of the tracker as it was before the update: {where}',
  'open.stepFailed': 'This tracker could not be fully updated to this version of the application ({problem}), so it is open read-only: the update is tried again the next time it is opened.\n\nSend the log (Setup > Maintenance > Open Log) to the tracker owner.',
  // Dat_Store.RefusalOf (R-APP-08): the tracker somebody else holds.
  'open.readOnly': 'This tracker is open read-only (locked by someone else, opened as read-only, or a version from the history): your changes cannot be saved.\n\nTo work in it, close it without saving and open it again when it is free.',
};
