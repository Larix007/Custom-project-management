// C-SCH-59 (Sch_ActivityBudget.EceBreakdownText, AddEceRow): what the
// estimate rows of one work item add up to, by cost category - the hours
// category (hours x rate) then the amount categories, in the order of the
// layout; a row of another category (information) costs nothing and is not
// counted. The rows of an item are those of its project whose key (project,
// part, type name) is its own, as the import links them (R-IMP-44).
import { entryActivityKey, entryCost, entryCostCategory, activityKey } from '../../domain/imports/estimate-entries';
import type { EstimateImportSpec } from '../../domain/imports/estimate-spec';
import type { Rec } from '../../domain/model/records';
import { clean } from '../../domain/util/text';
import { estimateSpecs } from './estimate';
import { EstimateWorld, type EstimateServices } from './estimate-world';

export interface EstimateBreakdown {
  spec: EstimateImportSpec;
  /** The rows counted: those of one of the categories listed. */
  rows: number;
  amounts: { category: string; amount: number }[];
}

/** The categories a breakdown lists, in order: hours first, then the amounts. */
export const breakdownCategories = (spec: Pick<EstimateImportSpec, 'layout'>): string[] => [spec.layout.costs.hours, ...spec.layout.costs.amounts];

/** The breakdown of a work item; undefined when no estimate of the pack feeds its entity. */
export function itemEstimateBreakdown(services: EstimateServices, entity: string, item: Rec): EstimateBreakdown | undefined {
  const spec = estimateSpecs(services.config).find((candidate) => candidate.model.item.entity === entity);
  if (!spec) return undefined;
  const world = new EstimateWorld(services, spec);
  const model = spec.model;
  const project = services.store.table(model.project.entity).get(clean(item[model.item.project]));
  const number = project ? clean(project[model.project.number]) : '';
  const level = clean(item[model.item.level]) === '' ? undefined : services.store.table(model.level.entity).get(clean(item[model.item.level]));
  const wanted = activityKey(number, level ? world.partNumberOf(level) : '', world.typeName(item[model.item.type]));
  const names = breakdownCategories(spec);
  const amounts = names.map((category) => ({ category, amount: 0 }));
  let rows = 0;
  if (number !== '') {
    for (const entry of world.entries(number)) {
      if (entryActivityKey(entry) !== wanted) continue;
      const category = entryCostCategory(entry, spec.layout);
      const index = names.findIndex((name) => name.toLowerCase() === category.toLowerCase());
      if (index < 0) continue;
      amounts[index]!.amount += entryCost(entry, spec.layout);
      rows += 1;
    }
  }
  return { spec, rows, amounts };
}

/** "ECE (CAD): Labour 1,200.00 / Direct services 0.00 / ..."; the `none` sentence when no row is counted. */
export function breakdownText(breakdown: Pick<EstimateBreakdown, 'rows' | 'amounts'>, words: { none: string; head: string; currency: string; amount(value: number): string }): string {
  if (breakdown.rows === 0) return words.none;
  const head = words.currency === '' ? words.head : `${words.head} (${words.currency})`;
  return `${head}: ${breakdown.amounts.map((part) => `${part.category} ${words.amount(part.amount)}`).join(' / ')}`;
}
