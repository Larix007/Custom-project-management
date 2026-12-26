// The options of the budget feature as the configuration screen edits
// them (architecture § 8 bis D): the periods open to actuals, the shape of the tree, the forecast.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

export const BUDGET_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    'periods.openMonthsMax': { type: 'number', integer: true, min: 0, max: 24, label: both('Months open to actuals', 'Mois ouverts aux réels'), help: both('How many months after the closed month may still receive actual amounts.', 'Combien de mois après le mois clôturé peuvent encore recevoir des montants réels.') },
    'periods.offerFromDay': { type: 'number', integer: true, min: 1, max: 31, label: both('Day the closing is offered from', 'Jour à partir duquel la clôture est proposée'), help: both('Day of the month from which closing the previous month is offered.', 'Jour du mois à partir duquel la clôture du mois précédent est proposée.') },
    'periods.offerNeedsActuals': { type: 'bool', label: both('Offer to close only a month with actuals', 'Ne proposer de clore qu’un mois qui a des réels') },
    'tree.levels': { type: 'items', minItems: 1, maxItems: 8, unique: true, label: both('Levels of the tree', 'Niveaux de l’arbre'), help: both('Outermost first: the line, the item, or a dimension of the ledger.', 'Du plus large au plus fin : la ligne, l’élément ou une dimension du grand livre.') },
    'tree.levels.*': { type: 'text', required: true, maxLength: 40, label: both('Level', 'Niveau') },
    'tree.maxColumns': { type: 'number', integer: true, min: 12, max: 240, label: both('Most month columns', 'Colonnes de mois au plus'), help: both('Beyond it, the oldest months are grouped by year.', 'Au-delà, les mois les plus anciens sont regroupés par année.') },
    'tree.detailedMonths': { type: 'number', integer: true, min: 1, max: 60, label: both('Months shown in detail', 'Mois affichés en détail') },
    'tree.listOrder': { type: 'items', unique: true, label: both('Dimensions kept in the order of their list', 'Dimensions gardées dans l’ordre de leur liste') },
    'forecast.countsRemainingDays': { type: 'bool', label: both('Spread on the remaining days', 'Répartir sur les jours restants'), help: both('An item under way spreads what is left on the days that remain.', 'Un élément en cours répartit le reste sur les jours qui restent.') },
    'adjustments.offTargetShown': { type: 'number', integer: true, min: 0, max: 50, label: both('Off-target adjustments listed', 'Ajustements hors cible listés') },
    'scenarios.list': { type: 'list', required: true, advanced: true, label: both('List of the scenarios', 'Liste des scénarios'), help: both('The value list whose values are the scenarios of the budget (forecast, actual, baseline…); their roles say what each one is.', 'La liste de valeurs dont les valeurs sont les scénarios du budget (prévision, réel, référence…) ; leurs rôles disent ce qu’est chacun.') },
    'currencies.protectedCodes': { type: 'items', unique: true, label: both('Currencies that cannot be removed', 'Devises qui ne peuvent pas être retirées') },
    'currencies.deliveredCodes': { type: 'items', unique: true, label: both('Currencies offered while the list is empty', 'Devises proposées tant que la liste est vide') },
  },
};
