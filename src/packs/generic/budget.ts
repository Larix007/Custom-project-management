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
];

export const BUDGET_ENTRY: EntityDef = {
  key: 'budgetEntry', label: 'Écriture de budget', labelPlural: 'Écritures de budget', class: 'work', removal: 'hard', undo: true,
  parent: [{ entity: 'project', field: 'project' }, { entity: 'workItem', field: 'task' }],
  options: { itemName: 'écriture de budget' },
  fields: [
    { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
    { key: 'scenario', label: 'Scénario', kind: 'list', list: 'BUDGET_SCENARIO', required: true, default: 'ACTUAL' },
    { key: 'category', label: 'Catégorie', kind: 'list', list: 'BUDGET_CATEGORY' },
    { key: 'task', label: 'Tâche', kind: 'ref', ref: 'workItem' },
    { key: 'month', label: 'Mois', kind: 'month' },
    { key: 'amount', label: 'Montant', kind: 'money', required: true, default: 0 },
    { key: 'comments', label: 'Commentaire', kind: 'text' },
    // An adjustment keeps where its total was typed and that total.
    { key: 'source', label: 'Origine', kind: 'list', list: 'BUDGET_SOURCE' },
    { key: 'scope', label: 'Portée de l’ajustement', kind: 'text' },
    { key: 'target', label: 'Total tapé', kind: 'money' },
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
  { id: 'budget', label: 'Budget', kind: 'pivot', scope: 'project', entity: 'budgetEntry', order: 8, options: { defaultLayout: 'ACTUAL', groupTotals: [], yearsAhead: 1 } },
  {
    id: 'budgetEntries', label: 'Écritures de budget', kind: 'grid', scope: 'project', entity: 'budgetEntry', order: 8,
    columns: [{ field: 'scenario', pinned: true }, { field: 'category' }, { field: 'task', width: 260 }, { field: 'month' }, { field: 'amount' }, { field: 'comments' }],
  },
];

export const BUDGET_FEATURE: BudgetOptions = {
  ledger: {
    entity: 'budgetEntry',
    fields: { project: 'project', scenario: 'scenario', month: 'month', amount: 'amount', comments: 'comments', source: 'source', sourceReference: 'scope', target: 'target' },
    // An amount sits on a category, or deeper on a task: never both in the same month.
    dimensions: [
      { key: 'category', field: 'category', kind: 'value', list: 'BUDGET_CATEGORY', label: 'Catégorie' },
      { key: 'item', field: 'task', kind: 'item', label: 'tâche' },
    ],
    sourceList: 'BUDGET_SOURCE',
    sourceRoles: { entered: 'entered', derived: 'derived' },
  },
  scenarios: { list: 'BUDGET_SCENARIO', roles: { computed: 'forecast', actual: 'actual', snapshot: 'baseline' } },
  periods: { closedThroughSetting: 'budgetClosedThrough', openMonthsMax: 2, offerFromDay: 20 },
  // The forecast is computed from the planned cost of the tasks, spread evenly from their start to their due date.
  forecast: { fields: { cost: 'cost', dimensions: { category: 'budgetCategory' } } },
  tree: { levels: ['category', 'item'], detailedMonths: 12, lastRole: 'reserved' },
  // A total or a subtotal typed for a month: its adjustment holds the difference with what its lines add up to.
  adjustments: { sourceRole: 'adjustment', category: 'category', adjustmentRole: 'reserved', scopes: { all: 'ALL', group: 'GROUP', total: 'TOTAL' } },
};
