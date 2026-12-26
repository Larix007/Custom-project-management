// The options of the outline feature as the configuration screen edits
// them (architecture § 8 bis D): the numbering scheme of the work breakdown, what a parent rolls up.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

const STYLES = choices(['decimal', '1, 2, 3', '1, 2, 3'], ['upperAlpha', 'A, B, C', 'A, B, C'], ['lowerAlpha', 'a, b, c', 'a, b, c'], ['upperRoman', 'I, II, III', 'I, II, III'], ['lowerRoman', 'i, ii, iii', 'i, ii, iii']);

export const OUTLINE_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    lines: { type: 'bool', label: both('The lines are levels of the outline', 'Les lignes sont des niveaux du plan') },
    'group.showEmpty': { type: 'bool', label: both('Show the empty groups', 'Afficher les groupes vides') },
    'wbs.styles': { type: 'items', minItems: 1, maxItems: 10, label: both('Numbering scheme', 'Schéma de numérotation'), help: both('The style of each depth, outermost first; the last one serves the deeper levels.', 'Le style de chaque profondeur, du plus large au plus fin ; le dernier sert aux niveaux plus profonds.') },
    'wbs.styles.*': { type: 'choice', choices: STYLES, label: both('Style', 'Style') },
    'wbs.separator': { type: 'text', maxLength: 3, label: both('Separator of the numbers', 'Séparateur des numéros') },
    'wbs.pad': { type: 'number', integer: true, min: 1, max: 6, label: both('Digits of a number', 'Chiffres d’un numéro'), help: both('2 writes 01, 02… so that the codes sort as texts.', '2 écrit 01, 02… pour que les codes se trient comme des textes.') },
    'wbs.start': { type: 'number', integer: true, min: 0, max: 1000, label: both('First number', 'Premier numéro') },
    'rollUp.dates': { type: 'bool', label: both('A parent takes the dates of its children', 'Un parent prend les dates de ses enfants') },
    'rollUp.effort': { type: 'bool', label: both('A parent adds up the effort of its children', 'Un parent additionne l’effort de ses enfants') },
  },
};
