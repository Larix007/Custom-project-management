// The options of the variance feature as the configuration screen edits
// them (architecture § 8 bis D): the thresholds of the alerts, the sections, the levels of the tree, how each measure reads and which side of it is unfavourable, the caps of the lists.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';
import { BAD_SIDES } from './report';
import { CHART_IDS, COMMITMENT_ROWS, DEFAULT_MEASURES, SECTION_IDS } from './options';

const FORMATS = Array.from(new Set(Object.values(DEFAULT_MEASURES).map((measure) => measure.format)));

export const VARIANCE_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    'alerts.amount': { type: 'number', min: 0, max: 1e12, label: both('Alert threshold (amount)', 'Seuil d’alerte (montant)'), help: both('A variance beyond this amount is flagged. 0: no alert on the amount.', 'Un écart au-delà de ce montant est signalé. 0 : pas d’alerte sur le montant.') },
    'alerts.percent': { type: 'number', min: 0, max: 100, label: both('Alert threshold (%)', 'Seuil d’alerte (%)'), help: both('A variance beyond this share of the budget is flagged. 0: no alert on the percentage.', 'Un écart au-delà de cette part du budget est signalé. 0 : pas d’alerte sur le pourcentage.') },
    sections: { type: 'items', minItems: 1, unique: true, label: both('Sections of the report', 'Sections du rapport'), help: both('In the order they are drawn.', 'Dans l’ordre où elles sont dessinées.') },
    'sections.*': { type: 'choice', choices: choices(...SECTION_IDS), label: both('Section', 'Section') },
    'tree.levels': { type: 'items', minItems: 1, maxItems: 8, unique: true, label: both('Levels of the tree', 'Niveaux de l’arbre'), help: both('Outermost first: the line, the item, or a dimension of the ledger.', 'Du plus large au plus fin : la ligne, l’élément ou une dimension du grand livre.') },
    'tree.levels.*': { type: 'text', required: true, maxLength: 40, label: both('Level', 'Niveau') },
    'measures.*.format': { type: 'choice', choices: choices(...FORMATS), label: both('Format of the measure', 'Format de la mesure'), help: both('How the measure reads: an amount, a signed amount, a percentage, an index…', 'Comment la mesure se lit : un montant, un montant signé, un pourcentage, un indice…') },
    'measures.*.bad': {
      type: 'choice', label: both('Unfavourable side', 'Côté défavorable'), help: both('The side of the measure drawn as unfavourable.', 'Le côté de la mesure dessiné comme défavorable.'),
      choices: choices(...BAD_SIDES.map((side): [string, string, string] => [side, { negative: 'Negative', below1: 'Below 1', above1: 'Above 1', never: 'Never judged' }[side], { negative: 'Négatif', below1: 'Sous 1', above1: 'Au-dessus de 1', never: 'Jamais jugé' }[side]])),
    },
    commitmentRows: { type: 'items', unique: true, label: both('Rows of the commitments', 'Lignes des engagements') },
    'commitmentRows.*': { type: 'choice', choices: choices(...COMMITMENT_ROWS), label: both('Row', 'Ligne') },
    charts: { type: 'items', unique: true, label: both('Charts', 'Graphiques') },
    'charts.*': { type: 'choice', choices: choices(...CHART_IDS), label: both('Chart', 'Graphique') },
    'caps.excludedOrders': { type: 'number', integer: true, min: 1, max: 500, label: both('Excluded orders listed at most', 'Commandes exclues listées au plus') },
    'caps.noRate': { type: 'number', integer: true, min: 1, max: 500, label: both('Currencies without a rate listed at most', 'Devises sans taux listées au plus') },
    'caps.eventNote': { type: 'number', integer: true, min: 100, max: 32767, label: both('Longest note of an event', 'Note d’événement la plus longue') },
  },
  defaults: { measures: DEFAULT_MEASURES, commitmentRows: [...COMMITMENT_ROWS] },
};
