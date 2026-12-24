// The ECE estimate imported from the customer's form, and the rules that map
// its columns to activity types (inventory 02 § 4.9).
import type { EntityDef } from '../../../domain/model/schema';
import { code, list, money, num, ref, refBy, stamp, text } from '../fields';
import { PROJECT_ARCHIVE, table } from './shared';

// One imported row of an ECE file. No single key in the Tracker: the composite
// key below (R-DAT-94). Importing a file replaces only the rows of its own dossier.
export const eceEntry: EntityDef = {
  key: 'eceEntry',
  label: 'ECE Entry',
  labelPlural: 'ECE Entries',
  ...table('tb_ece', '_ECE_Entries', 'none'),
  uniques: [{
    name: 'ECE row',
    fields: ['dossier', 'project', 'partNumber', 'eceCategory', 'eceType', 'workCategory', 'workType'],
    scope: 'all',
    ignoreEmpty: false,
  }],
  parent: [{ entity: 'project', field: 'project' }, { entity: 'activity', field: 'activity' }],
  removal: 'hard',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    // The Tracker links by number; a row without number is ignored.
    refBy('project', 'Project Number', 'project', { by: 'field', field: 'number' }, { required: true }),
    // Empty = a general row of the project.
    code('partNumber', 'Part Number', { options: { looseLink: { entity: 'part', field: 'number' } } }),
    text('eceCategory', 'ECE Category', { required: true }),
    text('eceType', 'ECE Type', { required: true }),
    // The name of the activity type the column was mapped to, as imported.
    text('activityType', 'Activity Type'),
    text('workCategory', 'Work Category'),
    // Filled = a row of hours, or a row of one of the amount tables.
    text('workType', 'Work Type'),
    num('hours', 'Hours'),
    // A rate as read from the file: kept exact, the cost (hours x rate) is rounded, not the rate.
    num('costPerHour', 'Cost per hour'),
    // The amount of a Direct services, Material or Tooling row.
    money('value', 'Value'),
    text('sourceFile', 'Source File', { required: true }),
    stamp('importedOn', 'Imported On', { required: true }),
    ref('activity', 'Activity ID', 'activity', { onTargetRemoved: 'clear' }),
    // One submitted ECE form (= the name of its source file).
    text('dossier', 'ECE Dossier', { required: true }),
    list('scope', 'ECE Scope', 'ECE_SCOPE', { emptyMeans: 'LEGACY' }),
    list('costCategory', 'Cost Category', 'COST_CATEGORY'),
  ],
};

// A saved rule: the columns of that ECE category and type feed that activity type.
// Nothing is delivered: the table starts empty and fills as the team maps its files.
export const eceActivityMap: EntityDef = {
  key: 'eceActivityMap',
  label: 'ECE Mapping Rule',
  labelPlural: 'ECE Mapping Rules',
  ...table('tb_ece_activity_map', '_ECE_ActivityMap', 'none'),
  uniques: [{ name: 'ECE category and type', fields: ['eceCategory', 'eceType'], scope: 'all', ignoreEmpty: false }],
  removal: 'hard',
  undo: true,
  class: 'reference',
  fields: [
    text('eceCategory', 'ECE Category', { required: true }),
    text('eceType', 'ECE Type', { required: true }),
    // Empty = not mapped yet.
    refBy('activityType', 'Activity Type Code', 'activityType', { by: 'id' }, { onTargetRemoved: 'clear' }),
  ],
};
