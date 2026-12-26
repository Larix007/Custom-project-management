// The options of the Gantt chart feature as the configuration screen edits
// them (architecture § 8 bis D): its scale, the levels and the columns it opens with, the colours of the stages, when a mark is due soon.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

const LEVELS = choices(['root', 'Project', 'Projet'], ['line', 'Line', 'Ligne'], ['item', 'Item', 'Élément'], ['stages', 'Stages', 'Étapes'], ['markers', 'Marks', 'Repères'], ['subItems', 'Sub-items', 'Sous-éléments']);

export const GANTT_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    defaultScale: { type: 'choice', choices: choices(['day', 'Day', 'Jour'], ['week', 'Week', 'Semaine'], ['month', 'Month', 'Mois'], ['quarter', 'Quarter', 'Trimestre'], ['year', 'Year', 'Année']), label: both('Time scale at opening', 'Échelle de temps à l’ouverture') },
    defaultLevels: { type: 'items', minItems: 1, unique: true, label: both('Levels shown at opening', 'Niveaux affichés à l’ouverture') },
    'defaultLevels.*': { type: 'choice', choices: LEVELS, label: both('Level', 'Niveau') },
    columns: { type: 'items', minItems: 1, unique: true, label: both('Columns of the table', 'Colonnes du tableau') },
    'columns.*': { type: 'choice', choices: choices('item', 'root', 'line', 'stage', 'status', 'start', 'end', 'float'), label: both('Column', 'Colonne') },
    itemOrder: { type: 'choice', choices: choices(['type', 'By type', 'Par type'], ['date', 'By date', 'Par date']), label: both('Order of the items', 'Ordre des éléments') },
    'markers.soonDays': { type: 'number', integer: true, min: 0, max: 365, label: both('A mark is due soon within (days)', 'Un repère est bientôt dû à moins de (jours)') },
    stagePalette: { type: 'items', minItems: 1, maxItems: 24, label: both('Colours of the stages', 'Couleurs des étapes'), help: both('Given to the stages in their order; the palette starts over when it runs out.', 'Données aux étapes dans leur ordre ; la palette recommence quand elle est épuisée.') },
    'stagePalette.*': { type: 'color', required: true, label: both('Colour', 'Couleur') },
    levelSeparator: { type: 'text', maxLength: 5, label: both('Separator of the levels', 'Séparateur des niveaux') },
  },
};
