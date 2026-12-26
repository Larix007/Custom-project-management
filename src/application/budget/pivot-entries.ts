// The entries of the project shown, read-only (Tracker Bud_EntryList;
// F-BUD-44, R-BUD-92): every amount the ledger holds for the project, as a
// list a line of which shows its details. Neither the stored rows of the
// computed scenario, nor the adjustments of a total, nor the entries of a
// hidden record are listed (the ledger leaves them out). Amounts are written
// by the cells of the view, where the rules decide what may be touched.
import { formatCents } from '../../domain/util/money';
import { clean } from '../../domain/util/text';
import type { BudgetServices } from './context';
import { dimensionLabel, projectEntries, type StoredEntry } from './ledger';
import { entryComment, entryReference, type CellList } from './pivot-cell';
import type { PivotModel } from './pivot-model';

const scenarioOf = (model: PivotModel, entry: StoredEntry): string => model.ctx.lists.label(model.ctx.options.scenarios.list, entry.scenario) || entry.scenario;

/** R-BUD-92: the period of an entry: "yyyy-mm", or the words of the column of what has no month. */
const periodOf = (services: BudgetServices, entry: StoredEntry): string => entry.month ?? services.i18n.t('budget.column.notDated');

/** The entries of the project in the order of the scenarios, then of the months (what is not dated last), then of the lines. */
function listed(model: PivotModel): StoredEntry[] {
  const order = model.ctx.lists.values(model.ctx.options.scenarios.list).map((value) => value.value.toUpperCase());
  const rank = (entry: StoredEntry): number => { const at = order.indexOf(entry.scenario.toUpperCase()); return at < 0 ? order.length : at; };
  const line = (entry: StoredEntry): string => model.ctx.options.ledger.dimensions.map((dimension) => entry.dims[dimension.key] ?? '').join('\u001f');
  return [...projectEntries(model.ctx, model.projectId)].sort((a, b) => rank(a) - rank(b) || (a.month ?? '9999-99').localeCompare(b.month ?? '9999-99') || line(a).localeCompare(line(b)));
}

/** F-BUD-44, R-BUD-92: the list: scenario, one column per dimension of the ledger, period, amount (in the currency of the project). */
export function entryList(services: BudgetServices, model: PivotModel): CellList {
  const { ctx } = model;
  const { i18n } = services;
  const { dimensions } = ctx.options.ledger;
  const entries = listed(model);
  return {
    computed: false,
    context: i18n.t('budget.pivot.entries.context', { count: entries.length, currency: model.display?.project ?? model.currency }),
    columns: [i18n.t('budget.entry.scenario'), ...dimensions.map((dimension) => dimension.label), i18n.t('budget.pivot.entries.period'), i18n.t('budget.entry.amount')],
    lines: entries.map((entry) => ({
      open: null, entry: entry.id, values: [scenarioOf(model, entry), ...dimensions.map((dimension) => dimensionLabel(ctx, dimension, entry.dims[dimension.key] ?? ''))],
      month: periodOf(services, entry), amount: entry.amount, note: '',
    })),
  };
}

/** R-BUD-92 ("Details..."): every field of the entry that holds something, then why nothing is changed from the list. */
export function entryDetails(services: BudgetServices, model: PivotModel, entryId: string): string {
  const { ctx } = model;
  const { i18n } = services;
  const entry = projectEntries(ctx, model.projectId, { includeHidden: true }).find((held) => held.id === entryId);
  if (!entry) return i18n.t('budget.pivot.entries.gone');
  const { dimensions, fields } = ctx.options.ledger;
  const order = fields.order ? clean(String(entry.rec[fields.order] ?? '')) : '';
  const parts: [string, string][] = [
    [i18n.t('budget.entry.scenario'), scenarioOf(model, entry)],
    ...dimensions.map((dimension): [string, string] => [dimension.label, entry.dims[dimension.key] ? dimensionLabel(ctx, dimension, entry.dims[dimension.key]!) : '']),
    [i18n.t('budget.pivot.entries.period'), periodOf(services, entry)],
    [i18n.t('budget.entry.amount'), `${formatCents(entry.amount)} ${model.display?.project ?? model.currency}`],
    [i18n.t('budget.entry.order'), order],
    [i18n.t('budget.entry.reference'), entryReference(ctx, entry)],
    [i18n.t('budget.entry.comments'), entryComment(ctx, entry)],
  ];
  return `${parts.filter(([, value]) => value !== '').map(([label, value]) => `${label}: ${value}`).join('\n')}\n\n${i18n.t('budget.pivot.entries.readOnly')}`;
}
