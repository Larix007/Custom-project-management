// C-CFG-18: the delivered Phase Template "eSync" (Dom_ESync), the 11 common project steps
// and the three Substantiation variants (CR; CRAM and MD-CRAM; QS), built on the
// delivered catalogue with the rules of the source.
import { ACTIVITY_TYPE_TUPLES } from './catalogue.data';
import { activityTypeSeeds, splitCodes } from './catalogue';
import { ESYNC_TUPLES, FORMER_TASK_LISTS, TYPE_RENAME_TUPLES } from './esync.data';
import type { ESyncTuple } from './esync.data';

type Row = Record<string, unknown>;

export interface ESyncRow {
  code: string;
  /** Lead time in days; null = the Default Lead Time of the type. */
  leadTime: number | null;
  predecessors: string[];
  /** Empty = every Substantiation Type. */
  substantiationTypes: string[];
}

/** "CRAM; MD-CRAM" -> the values. */
export function splitSubstantiationTypes(text: string): string[] {
  return text.split(/[;,]/).map((value) => value.trim()).filter((value) => value.length > 0);
}

/**
 * Dom_ESync.WithDefaultPredecessors: a row without predecessor takes the row
 * before it in the list of its variant - for a common row the common row before
 * it; for a row of a variant the row before it in that variant, else the last
 * common row. The first common row stays without one: it is the root.
 */
export function withDefaultPredecessors(rows: readonly ESyncTuple[]): ESyncRow[] {
  const lastByVariant = new Map<string, string>();
  let lastCommon: string | undefined;
  return rows.map(([code, leadTime, predecessorText, substText]) => {
    const variant = substText.trim().toUpperCase();
    let predecessors = splitCodes(predecessorText);
    if (predecessors.length === 0) {
      const fallback = variant === '' ? lastCommon : lastByVariant.get(variant) ?? lastCommon;
      predecessors = fallback === undefined ? [] : [fallback];
    }
    if (variant === '') lastCommon = code;
    else lastByVariant.set(variant, code);
    return { code, leadTime, predecessors, substantiationTypes: splitSubstantiationTypes(substText) };
  });
}

const sameCodes = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((code, index) => code === b[index]);

/**
 * Dom_ESync.ESyncItemsOf (rule of the templates, Dom_Phases.StoredLeadTime and
 * OwnPredecessors): a lead time or predecessors equal to those of the type are
 * stored empty, so that the CURRENT default of the type applies.
 */
export function storedItems(
  rows: readonly ESyncRow[],
  typeLeadTime: ReadonlyMap<string, number>,
  typePredecessors: ReadonlyMap<string, readonly string[]>,
): ESyncRow[] {
  return rows.map((row) => ({
    ...row,
    leadTime: row.leadTime === null || row.leadTime === typeLeadTime.get(row.code) ? null : row.leadTime,
    predecessors: sameCodes(row.predecessors, typePredecessors.get(row.code) ?? []) ? [] : row.predecessors,
  }));
}

export const ESYNC_TEMPLATE_ID = 'PTPL-01';
export const ESYNC_TEMPLATE_NAME = 'eSync';

/** The 55 activities of the delivered template, as stored. */
export const esyncItems: ESyncRow[] = storedItems(
  withDefaultPredecessors(ESYNC_TUPLES),
  new Map(ACTIVITY_TYPE_TUPLES.map(([code, , , leadTime]) => [code, leadTime])),
  new Map(activityTypeSeeds.map((type) => [String(type['id']), type['predecessors'] as string[]])),
);

/** The activity types of the eSync list (38 of the 76): the others are the team's own steps. */
export const esyncTypeCodes: string[] = [...new Set(ESYNC_TUPLES.map(([code]) => code))];

export const phaseTemplateSeeds: Row[] = [{ id: ESYNC_TEMPLATE_ID, name: ESYNC_TEMPLATE_NAME }];

export const phaseTemplateItemSeeds: Row[] = esyncItems.map((item, index) => ({
  id: `${ESYNC_TEMPLATE_ID}-${String(index + 1).padStart(2, '0')}`,
  template: ESYNC_TEMPLATE_ID,
  type: item.code,
  ...(item.leadTime === null ? {} : { leadTime: item.leadTime }),
  predecessors: item.predecessors,
  sortOrder: index + 1,
  substantiationTypes: item.substantiationTypes,
}));

/**
 * The names eleven delivered types carried before the revised eSync list, with
 * the name of the list (Dom_ESyncList.TypeRenames): read as former names of the
 * type when an older tracker is imported.
 */
export const typeRenames: { code: string; from: string; to: string }[] = TYPE_RENAME_TUPLES.map(
  ([code, from, to]) => ({ code, from, to }),
);

/**
 * The ten checklists the Tracker delivered until it stopped delivering any
 * (Dom_TaskLists, data update 10): a new workspace holds no task list. Kept so
 * that an imported list still as delivered can be recognised.
 */
export const formerTaskLists: { type: string; titles: string[] }[] = FORMER_TASK_LISTS.map(([type, titles]) => ({
  type, titles: [...titles],
}));
