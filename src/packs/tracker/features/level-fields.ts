// F-SCH-39: the "PN Level Fields" view of the PN Level form (Sch_LevelFields.Layout).
// The Tracker lays the customer fields of a PN Level out in named groups; here
// the same groups are DATA: a form layout the workspace may change in
// Configuration > Forms. The fields the view shows greyed from the Sourcing
// list (suppliers, supply modes, plants) are the derived facade of the PN
// Level: the form shows them read only in the same two groups.
import type { FormLayout } from '../../../domain/model/pack';
import type { FieldDef } from '../../../domain/model/schema';

/** The groups of the view, in its order, each with its fields (keys of the PN Level). */
export const LEVEL_FIELD_GROUPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Identification', ['engineModel', 'projectSpace', 'eceNumber', 'nha', 'purchaseOrganisation']],
  ['Team and status', ['pnStatus', 'maName', 'pceName', 'stoName', 'actionOwners']],
  ['Numbers', ['nnpoNumber', 'nnpoDate', 'dvpmCramCrNumber', 'shoppingCartNumber']],
  ['RFA and QN', ['rfaNumber', 'rfaStatus', 'qnNumber', 'qnStatus']],
  ['Quantities', ['developmentPartQty', 'contingencyPartQty']],
  ['Current supplier', ['currentSupplierName', 'currentSupplierNumber', 'currentSupplyMode', 'currentPlant', 'currentSupplierCoverageEndDate']],
  ['Future supplier', ['futureSupplierName', 'futureSupplierNumber', 'futureSupplyMode', 'futurePlant']],
  ['PPAP and tooling', ['ppapFlag', 'ppapStatus', 'ppapQuantityAtPwc', 'toolingGoNogo', 'nreStatus']],
  ['Raw material', ['rmInformation']],
  ['Comments', ['comments']],
];

/** The layout of the form: the general fields first, as delivered, then the groups of the view. */
export function levelFieldsLayout(fields: readonly FieldDef[]): FormLayout {
  const grouped = LEVEL_FIELD_GROUPS.flatMap(([, keys]) => keys);
  const known = new Set(fields.map((field) => field.key));
  const placed = new Set(grouped);
  const groups: Record<string, string> = {};
  for (const [group, keys] of LEVEL_FIELD_GROUPS) for (const key of keys) if (known.has(key)) groups[key] = group;
  return {
    order: [...fields.map((field) => field.key).filter((key) => !placed.has(key)), ...grouped.filter((key) => known.has(key))],
    groups,
  };
}
