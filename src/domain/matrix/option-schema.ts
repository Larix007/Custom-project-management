// The options of the matrix feature as the configuration screen edits
// them (architecture § 8 bis D): its display modes, the colours of the families and of the states of a cell, when a date is due soon.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

const LOOK = (en: string, fr: string): FeatureOptions['specs'][string] => ({ type: 'color', label: both(en, fr) });

export const MATRIX_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    soonDays: { type: 'number', integer: true, min: 0, max: 365, label: both('A date is due soon within (days)', 'Une date est bientôt due à moins de (jours)') },
    defaultColor: { type: 'color', required: true, label: both('Colour of a family without one', 'Couleur d’une famille qui n’en a pas') },
    'families.*.color': { type: 'color', required: true, label: both('Colour of the family', 'Couleur de la famille') },
    'families.*.rank': { type: 'number', integer: true, min: 0, max: 99, label: both('Rank of the family', 'Rang de la famille') },
    'families.*.label': { type: 'text', required: true, maxLength: 60, label: both('Name of the family', 'Nom de la famille') },
    modes: { type: 'items', minItems: 1, maxItems: 12, label: both('Display modes', 'Modes d’affichage'), help: both('What a cell of the matrix shows: the end date, the deadline, a text, the lead time, an amount.', 'Ce qu’affiche une cellule de la matrice : la date de fin, l’échéance, un texte, le délai, un montant.') },
    'modes.*.kind': { type: 'choice', choices: choices(['end', 'End date', 'Date de fin'], ['deadline', 'Deadline', 'Échéance'], ['text', 'Text', 'Texte'], ['lead', 'Lead time', 'Délai'], ['amount', 'Amount', 'Montant']), label: both('What the mode shows', 'Ce que montre le mode') },
    'modes.*.priority': { type: 'number', integer: true, min: 0, max: 99, label: both('Priority of the mode', 'Priorité du mode') },
    'modes.*.infoLabel': { type: 'text', label: both('Name on the information line', 'Nom sur la ligne d’information') },
    'modes.*.withoutSubItems': { type: 'bool', label: both('Without the sub-items', 'Sans les sous-éléments') },
    'modes.*.noDeadlineColors': { type: 'bool', label: both('Without the colours of the deadlines', 'Sans les couleurs d’échéance') },
    'looks.*.background': LOOK('Background', 'Fond'),
    'looks.*.color': LOOK('Text colour', 'Couleur du texte'),
    'looks.*.italic': { type: 'bool', label: both('Italic', 'Italique') },
    'looks.*.bold': { type: 'bool', label: both('Bold', 'Gras') },
    massMaxText: { type: 'number', integer: true, min: 100, max: 32767, label: both('Longest text written in a batch', 'Texte le plus long écrit en lot') },
    typeColumns: { type: 'choice', choices: choices(['met', 'Only the types used', 'Seulement les types utilisés'], ['all', 'Every active type', 'Tous les types actifs']), label: both('Columns of the matrix', 'Colonnes de la matrice'), help: both('A column for each type that at least one item has, or for every active type of the catalogue.', 'Une colonne pour chaque type qu’au moins un élément a, ou pour chaque type actif du catalogue.') },
    subItemsFirst: { type: 'bool', label: both('Sub-items before their item', 'Sous-éléments avant leur élément') },
  },
};
