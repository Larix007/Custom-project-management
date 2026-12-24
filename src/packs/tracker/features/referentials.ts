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
};
