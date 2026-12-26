// The budget of the generic pack: a planned cost on each task, spread evenly
// over its dates; actual amounts typed a month at a time, by category or by
// task; periods that close. Data only: the engine (domain/budget) reads these
// names, none is known to the code.
import type { BudgetOptions } from '../../domain/budget/options';
import type { EntityDef, ListDef, SettingDef, ViewDef } from '../../domain/model/schema';

export const BUDGET_LISTS: ListDef[] = [
  {
    id: 'BUDGET_SCENARIO', label: 'Scénarios de budget',
    values: [
      { value: 'PLAN', label: 'Plan', roles: ['baseline'], color: '#636A76' },
      { value: 'FORECAST', label: 'Prévision', roles: ['forecast'], color: '#4338CA' },
      { value: 'ACTUAL', label: 'Réel', roles: ['actual', 'default'], color: '#17794A' },
    ],
  },
  {
    id: 'BUDGET_CATEGORY', label: 'Catégories de dépense',
    values: [
      { value: 'LABOUR', label: 'Main-d’œuvre', roles: ['default'] },
      { value: 'PURCHASES', label: 'Achats' },
      { value: 'SERVICES', label: 'Services' },
      { value: 'TRAVEL', label: 'Déplacements' },
      { value: 'OTHER', label: 'Autres' },
      // The line of the totals typed by hand (the adjustments): reserved, shown last.
      { value: 'ADJUSTMENT', label: 'Ajustement', roles: ['reserved'] },
    ],
  },
  {
    // Where an amount comes from: typed, taken from the forecast, or the adjustment of a total typed.
    id: 'BUDGET_SOURCE', label: 'Origines d’un montant',
    values: [
      { value: 'MANUAL', label: 'Saisi', roles: ['entered', 'default'] },
      { value: 'DERIVED', label: 'Repris de la prévision', roles: ['derived'] },
      { value: 'ADJUSTMENT', label: 'Ajustement d’un total', roles: ['adjustment'] },
    ],
  },
  {
    // The states of a version of the plan: one draft at most, one version in force, the others replaced.
    id: 'BUDGET_VERSION_STATUS', label: 'États d’une version du plan',
    values: [
      { value: 'DRAFT', label: 'Brouillon', roles: ['draft', 'open', 'default'], color: '#B45309' },
      { value: 'CURRENT', label: 'En vigueur', roles: ['current'], color: '#17794A' },
      { value: 'SUPERSEDED', label: 'Remplacée', roles: ['superseded', 'closed'], color: '#636A76' },
    ],
  },
];

// A version of the plan of a project: opened as a draft (blank, or a copy of the forecast), typed, then
// approved under a name; the version in force is the one the reports compare the forecast and the actuals with.
export const BUDGET_VERSION: EntityDef = {
  key: 'budgetVersion', label: 'Version du plan', labelPlural: 'Versions du plan', class: 'work', removal: 'hard', undo: true,
  parent: [{ entity: 'project', field: 'project' }],
  titleField: 'version',
  uniques: [{ name: 'version du projet', fields: ['project', 'version'], scope: 'all' }],
  options: { itemName: 'version du plan' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'version', label: 'Version', kind: 'integer', required: true, min: 1 },
    { key: 'status', label: 'État', kind: 'list', list: 'BUDGET_VERSION_STATUS', required: true, default: 'DRAFT' },
    { key: 'createdOn', label: 'Ouverte le', kind: 'timestamp' },
    { key: 'appliedOn', label: 'Approuvée le', kind: 'timestamp' },
    { key: 'approvedBy', label: 'Approuvée par', kind: 'text' },
    { key: 'reference', label: 'Référence du changement', kind: 'text' },
    { key: 'comments', label: 'Commentaire', kind: 'longtext' },
  ],
};

export const BUDGET_ENTRY: EntityDef = {
  key: 'budgetEntry', label: 'Écriture de budget', labelPlural: 'Écritures de budget', class: 'work', removal: 'hard', undo: true,
  parent: [{ entity: 'project', field: 'project' }, { entity: 'workItem', field: 'task' }],
  options: { itemName: 'écriture de budget' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'scenario', label: 'Scénario', kind: 'list', list: 'BUDGET_SCENARIO', required: true, default: 'ACTUAL' },
    { key: 'category', label: 'Catégorie', kind: 'list', list: 'BUDGET_CATEGORY', required: true },
    { key: 'task', label: 'Tâche', kind: 'ref', ref: 'workItem' },
    { key: 'month', label: 'Mois', kind: 'month', required: true },
    { key: 'amount', label: 'Montant', kind: 'money', required: true, default: 0 },
    { key: 'comments', label: 'Commentaire', kind: 'text' },
    // Written by the engine, never typed: where an amount comes from; an adjustment keeps where its total was typed and that total.
    { key: 'source', label: 'Origine', kind: 'list', list: 'BUDGET_SOURCE', options: { hidden: true } },
    { key: 'scope', label: 'Portée de l’ajustement', kind: 'text', options: { hidden: true } },
    { key: 'target', label: 'Total tapé', kind: 'money', options: { hidden: true } },
    // Filled for an amount of the plan only: the version it belongs to.
    { key: 'version', label: 'Version du plan', kind: 'ref', ref: 'budgetVersion' },
  ],
};

export const BUDGET_SETTINGS: SettingDef[] = [
  {
    key: 'budgetClosedThrough', label: 'Réel clos jusqu’à', kind: 'month', scope: 'workspace',
    help: 'Le dernier mois clos pour les montants réels ; vide = aucun mois clos.',
  },
];

export const BUDGET_VIEWS: ViewDef[] = [
  // The budget as a tree of categories and tasks over the months: the plan, the forecast computed from the tasks and the actuals, alone or side by side.
  { id: 'budget', label: 'Budget', kind: 'pivot', scope: 'project', entity: 'budgetEntry', order: 8, options: {
      defaultLayout: 'ACTUAL', groupTotals: [], yearsAhead: 1,
      // The menu of a cell ends with the months to close, the totals typed and the versions of the plan.
      menu: ['budget.periods', 'budget.adjustments', '-', 'budget.versions', 'budget.versions.compare'],
    },
  },
  {
    id: 'budgetEntries', label: 'Écritures de budget', kind: 'grid', scope: 'project', entity: 'budgetEntry', order: 8,
    columns: [{ field: 'scenario', pinned: true }, { field: 'category' }, { field: 'task', width: 260 }, { field: 'month' }, { field: 'amount' }, { field: 'comments' }],
  },
];

export const BUDGET_FEATURE: BudgetOptions = {
  ledger: {
    entity: 'budgetEntry',
    fields: { project: 'project', scenario: 'scenario', month: 'month', amount: 'amount', comments: 'comments', source: 'source', sourceReference: 'scope', target: 'target', version: 'version' },
    // An amount sits on a category, or deeper on a task: never both in the same month.
    dimensions: [
      { key: 'category', field: 'category', kind: 'value', list: 'BUDGET_CATEGORY', label: 'Catégorie' },
      { key: 'item', field: 'task', kind: 'item', label: 'tâche' },
    ],
    sourceList: 'BUDGET_SOURCE',
    sourceRoles: { entered: 'entered', derived: 'derived' },
  },
  scenarios: { list: 'BUDGET_SCENARIO', roles: { computed: 'forecast', actual: 'actual', snapshot: 'baseline' } },
  periods: { closedThroughSetting: 'budgetClosedThrough', openMonthsMax: 2, offerFromDay: 20, offerNeedsActuals: true },
  // The forecast is computed from the planned cost of the tasks, spread evenly from their start to their due date.
  forecast: { fields: { cost: 'cost', dimensions: { category: 'budgetCategory' } } },
  tree: { levels: ['category', 'item'], detailedMonths: 12, lastRole: 'reserved' },
  // A total or a subtotal typed for a month: its adjustment holds the difference with what its lines add up to.
  adjustments: { sourceRole: 'adjustment', category: 'category', adjustmentRole: 'reserved', scopes: { all: 'ALL', group: 'GROUP', total: 'TOTAL' } },
};
