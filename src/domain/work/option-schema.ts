// The options of the work feature as the configuration screen edits
// them (architecture § 8 bis D): what closing and reopening entail, the limits of the texts and of the lead times, the depth of the sub-items.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

export const WORK_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    onePerTypePerLine: { type: 'bool', label: both('One item per type and per line', 'Un élément par type et par ligne') },
    'subItems.maxDepth': { type: 'number', integer: true, min: 1, max: 10, label: both('Depth of the sub-items', 'Profondeur des sous-éléments') },
    'cascades.closeSubItems': { type: 'bool', label: both('Closing an item closes its sub-items', 'Clore un élément clôt ses sous-éléments') },
    'cascades.endDateReopens': { type: 'bool', label: both('A new end date reopens a closed item', 'Une nouvelle date de fin rouvre un élément clos') },
    'cascades.subItemReopensParent': { type: 'bool', label: both('Reopening a sub-item reopens its item', 'Rouvrir un sous-élément rouvre son élément') },
    'cascades.parentFollowsSubItems': { type: 'bool', label: both('An item follows the state of its sub-items', 'Un élément suit l’état de ses sous-éléments') },
    maxLeadTime: { type: 'number', integer: true, min: 1, max: 36500, label: both('Longest lead time (days)', 'Délai le plus long (jours)') },
    maxComments: { type: 'number', integer: true, min: 100, max: 32767, label: both('Longest comments', 'Commentaires les plus longs') },
    newItemCopiesLead: { type: 'bool', label: both('A new item takes the lead time of its type', 'Un nouvel élément prend le délai de son type') },
    soonDays: { type: 'number', integer: true, min: 0, max: 365, label: both('Due soon within (days)', 'Bientôt dû à moins de (jours)') },
    'levelChange.noteHead': { type: 'text', maxLength: 200, label: both('Heading of the note of a change of level', 'En-tête de la note d’un changement de niveau') },
    'levelChange.noteOverflow': { type: 'text', maxLength: 200, label: both('End of comments too long to keep', 'Fin des commentaires trop longs pour être gardés') },
    'events.maxDescription': { type: 'number', integer: true, min: 100, max: 32767, label: both('Longest description of an event', 'Description d’événement la plus longue') },
    'stages.idFloor': { type: 'number', integer: true, min: 0, max: 100000, advanced: true, label: both('First number of a stage added', 'Premier numéro d’une étape ajoutée') },
  },
};
