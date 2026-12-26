// The options of the agenda feature as the configuration screen edits
// them (architecture § 8 bis D): how many weeks it shows and when an item is flagged.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

const WEEKS = { type: 'number', integer: true, min: 1, max: 104 } as const;

export const AGENDA_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    warningDays: { type: 'number', integer: true, min: 0, max: 365, label: both('An item is near within (days)', 'Un élément est proche à moins de (jours)') },
    'weeks.min': { ...WEEKS, label: both('Fewest weeks shown', 'Semaines affichées au moins') },
    'weeks.max': { ...WEEKS, label: both('Most weeks shown', 'Semaines affichées au plus') },
    'weeks.default': { ...WEEKS, label: both('Weeks shown at opening', 'Semaines affichées à l’ouverture') },
    editComments: { type: 'bool', label: both('Comments are edited in the agenda', 'Les commentaires se modifient dans l’agenda') },
    'mine.assignments': { type: 'bool', label: both('"Mine" follows the assignments', '« Les miens » suit les affectations') },
  },
};
