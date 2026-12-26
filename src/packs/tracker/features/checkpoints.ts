// What the Tracker says of its Milestones (`features.checkpoints`): derived
// checkpoints, due soon within 28 days (C-PLN-47), the six choices of "Show"
// (C-PLN-51), the ten columns of the Milestones sheet (C-PLN-53) and the seven
// Milestones "Restore Defaults" brings back (C-CFG-16). Data only: every value
// may be changed in the application.
import type { CheckpointOptions } from '../../../domain/checkpoints/options';
import type { ViewDef } from '../../../domain/model/schema';
import { DEFAULT_MILESTONE_TEMPLATE, milestoneSeeds } from '../seeds/catalogue';

export const checkpointsFeature: CheckpointOptions = {
  derived: {
    soonDays: 28,
    shows: [
      { code: 'ALL' }, { code: 'LATE', states: ['late'] }, { code: 'SOON', states: ['soon'] },
      { code: 'MISSING', has: 'missing' }, { code: 'UNJUSTIFIED', has: 'unjustified' }, { code: 'DONE', states: ['done'] },
    ],
    showList: 'MILESTONE_SHOW',
    showSetting: 'Tracker_MilestoneShow',
    projectSetting: 'Tracker_MilestoneProject',
    columns: ['project', 'name', 'line', 'date', 'state', 'closed', 'missing', 'missingTypes', 'unjustified', 'daysLate'],
    labels: { PROJECT: ['number', 'name'], TRANSITION: ['part.number', 'part.description'] },
    templatePrefix: 'TPL-',
    defaultTemplate: DEFAULT_MILESTONE_TEMPLATE,
    // Dom_Rules.DefaultGateRow: the seven Milestones of the default template, as they are delivered.
    defaults: milestoneSeeds.map((row) => ({
      name: String(row['name']), level: String(row['level']), closing: String(row['closingType'] ?? ''), required: (row['requiredTypes'] as string[] | undefined) ?? [],
    })),
  },
};

/** The Milestones sheet (C-PLN-53) and the Agenda (C-PLN-63), as views of a project that can also show every project. */
export const checkpointViews: ViewDef[] = [
  // F-PLN-57 (Agd_Menu), F-PLN-47 (Gat_Menu): what the menu of a line adds from the other subsystems - Open Budget,
  // the documents of the workspace ("Check Milestone Template..." is an entry of the view itself).
  // F-SCH-07 (Sch_ActivityGesture "Tasks"): Tasks... opens the checklist of the activity of the line.
  { id: 'agenda', label: 'Agenda', kind: 'agenda', scope: 'project', entity: 'activity', order: 30, options: { menu: ['window.tasks', 'budget.open', 'menu.Doc_References'] } },
  {
    id: 'milestones', label: 'Milestones', kind: 'checkpoints', scope: 'project', entity: 'milestone', order: 31,
    options: { menu: ['budget.open', 'menu.Doc_References'] },
  },
];
