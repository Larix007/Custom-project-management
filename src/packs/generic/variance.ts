// The budget report of the generic pack: the plan against the forecast and
// the actuals by category and task, the cost indicators, the earned value and
// the months, with alert thresholds the workspace sets. Data only: the report
// engine (domain/variance) reads these names, none is known to the code.
import type { SettingDef, ViewDef } from '../../domain/model/schema';

export const VARIANCE_SETTINGS: SettingDef[] = [
  {
    key: 'varianceVersion', label: 'Écarts : version du plan', kind: 'integer', scope: 'user', min: 1,
    help: 'La version du plan à laquelle le rapport compare ; vide = la version active (le brouillon, sinon celle en vigueur).',
  },
  {
    key: 'varianceProjectTotal', label: 'Écarts : total du projet', kind: 'bool', scope: 'user', default: true,
    help: 'Montre la ligne de total du projet en tête du tableau des écarts.',
  },
  {
    key: 'varianceStatusMonth', label: 'Écarts : mois d’avancement', kind: 'month', scope: 'user',
    help: 'Le mois auquel la valeur acquise est arrêtée ; vide = le dernier mois complet.',
  },
  {
    key: 'varianceAlertAmount', label: 'Écarts : seuil d’alerte en montant', kind: 'money', scope: 'workspace', default: 500000, min: 0,
    help: 'Un mois est signalé quand l’écart entre la prévision et le réel dépasse ce montant ; 0 = pas de seuil en montant.',
  },
  {
    key: 'varianceAlertPercent', label: 'Écarts : seuil d’alerte en %', kind: 'percent', scope: 'workspace', default: 10, min: 0,
    help: 'Un mois est signalé quand l’écart dépasse ce pourcentage de la prévision ; 0 = pas de seuil en pourcentage.',
  },
];

export const VARIANCE_VIEWS: ViewDef[] = [
  // The entity is the ledger the report reads.
  { id: 'budgetVariance', label: 'Écarts de budget', kind: 'report', scope: 'project', entity: 'budgetEntry', order: 8 },
];

export const VARIANCE_FEATURE = {
  sections: ['lines', 'indicators', 'commitments', 'earned', 'monthly'],
  // No purchase order in this pack: of the commitments only how the plan changed from its first version.
  commitmentRows: ['original', 'changes'],
  // No project event in this pack: the months carry no annotation column.
  columns: { monthly: ['bac', 'forecast', 'actual', 'gap'] },
  // The levels after the project: the categories of expense.
  levelDimension: 'category',
  tree: { levels: ['category', 'item'], listOrder: ['category'] },
  alerts: { amountSetting: 'varianceAlertAmount', percentSetting: 'varianceAlertPercent', amount: 500000, percent: 10 },
  filters: { versionSetting: 'varianceVersion', totalSetting: 'varianceProjectTotal', statusMonthSetting: 'varianceStatusMonth' },
  caps: { excludedOrders: 10, noRate: 15, eventNote: 2000 },
  charts: ['sCurve', 'bars'],
  chartDimension: 'category',
  backView: 'budget',
};
