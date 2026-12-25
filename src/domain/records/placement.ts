// Where a new record goes in an ordered catalogue: grouped by ranked stages
// (port of Ref_Catalog.PlaceOf — R-CFG-19, C-CFG-24), or last among the
// records of its parent (the items of a template — R-CFG-31).

/**
 * What an entity declares under `options.autoPlace`. Either the field naming
 * the group (stage) of a record and the entity that ranks the groups, or only
 * `within`: the new record then goes last among the records of the same parent,
 * or only `step`: it goes last in the whole list.
 */
export interface PlacementOptions {
  /** The field naming the group (stage) of a record. */
  group?: string;
  /** The entity of the groups and its own sort field: the rank of a group is its position there. */
  groupEntity?: string;
  groupOrder?: string;
  /** The field naming what the order is counted in (the template of an item): highest order there + step (R-CFG-31). */
  within?: string;
  /** Added after the highest order when the record has no ranked group (C-CFG-24). */
  step?: number;
}

/** The placement an entity declares, if it places its new records itself. */
export function placementOf(def: { options?: Record<string, unknown> }): PlacementOptions | undefined {
  const declared = def.options?.autoPlace;
  if (typeof declared !== 'object' || declared === null) return undefined;
  const { group, groupEntity, groupOrder, within, step } = declared as Record<string, unknown>;
  const more = { within: typeof within === 'string' ? within : undefined, step: typeof step === 'number' ? step : undefined };
  if (typeof group === 'string' && typeof groupEntity === 'string' && typeof groupOrder === 'string') return { group, groupEntity, groupOrder, ...more };
  // `step` alone: one ordered list, a new record goes last (R-CFG-12: highest order + step).
  return more.within !== undefined || more.step !== undefined ? more : undefined;
}

export interface PlacedRow { order: number; rank: number }
export interface Placement { order: number; /** Every existing order at or above this one moves up by one. */ shiftFrom?: number }

export const PLACEMENT_STEP = 10;

/**
 * After the last record of its group; when the group is empty, after the last
 * record of the nearest earlier group that has one; when there is none,
 * before all (lowest order, at least 1). Without a ranked group or in an
 * empty catalogue: highest order + step.
 */
export function placeOf(rows: readonly PlacedRow[], newRank: number, step: number = PLACEMENT_STEP): Placement {
  let highest = 0;
  let lowest = 0;
  let anchor: PlacedRow | undefined;
  rows.forEach((row, index) => {
    if (index === 0 || row.order > highest) highest = row.order;
    if (index === 0 || row.order < lowest) lowest = row.order;
    if (row.rank > 0 && row.rank <= newRank && (!anchor || row.rank > anchor.rank || (row.rank === anchor.rank && row.order > anchor.order))) anchor = row;
  });
  if (newRank === 0 || rows.length === 0) return { order: highest + step };
  const target = anchor ? anchor.order + 1 : Math.max(1, lowest);
  return rows.some((row) => row.order === target) ? { order: target, shiftFrom: target } : { order: target };
}
