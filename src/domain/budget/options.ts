// What a pack declares to get a budget (pack.features.budget): the ledger of
// monthly entries and its dimensions, the scenarios, the calendar of periods,
// where the computed scenario reads its amounts, the currencies, the purchase
// orders. Every entity, field, list and role is named here: the engine knows
// none of them (architecture § 3, principle 1).
import type { ListLookup } from '../model/reading';
import type { PeriodRules } from './periods';
import type { SpreadKind } from './spread';

/**
 * A dimension of the ledger, from the widest (first) to the finest. A 'value'
 * dimension holds a value of a list; a 'line' one the record of a level of the
 * hierarchy; an 'item' one a work item. An entry sits at its deepest dimension
 * held; 'line' and 'item' exclude each other on an entry.
 */
export interface LedgerDimension {
  key: string;
  field: string;
  kind: 'value' | 'line' | 'item';
  /** The list of a 'value' dimension. */
  list?: string;
  /** How messages name it ("Budget Type"). */
  label: string;
}

export interface LedgerOptions {
  entity: string;
  fields: {
    project: string;
    scenario: string;
    month: string;
    amount: string;
    /** The version of the snapshot scenario an entry belongs to. */
    version?: string;
    order?: string;
    sourceReference?: string;
    comments?: string;
    source?: string;
    /** What the source item costs in all, on a materialised entry. */
    target?: string;
  };
  dimensions: LedgerDimension[];
  /** The list of the provenance of an entry and its roles. */
  sourceList?: string;
  sourceRoles?: { entered: string; derived: string };
}

export interface ScenarioOptions {
  list: string;
  /** Roles of the list values: the scenario computed from the work items, the one typed a month at a time, the snapshot. */
  roles: { computed: string; actual: string; snapshot?: string };
}

export interface PeriodOptions extends Partial<PeriodRules> {
  /** The shared setting that holds the last closed month. */
  closedThroughSetting: string;
  /** The closing is offered only for a month that holds actual amounts; otherwise from the day alone, whatever the ledger holds (R-BUD-24). */
  offerNeedsActuals?: boolean;
}

export interface CorrectionOptions {
  entity: string;
  fields: {
    project: string; scenario: string; month: string; oldAmount: string; newAmount: string; reason: string;
    by: string; on: string; gesture: string;
    /** The field of the journal for each dimension of the ledger, by dimension key. */
    dimensions: Record<string, string>;
  };
}

export interface ForecastOptions {
  /** Fields of the work item. */
  fields: {
    cost: string;
    estimate?: string;
    mode?: string;
    currency?: string;
    /** The field of the item for a dimension of the ledger, by dimension key (its own value, else the default of its type). */
    dimensions?: Record<string, string>;
  };
  modeList?: string;
  /** The role of the list values of each way of spreading; a value without one spreads evenly. */
  modeRoles?: Partial<Record<SpreadKind, string>>;
  /** V-265: the first month weighs the days left from the start day (true), or its day number. */
  countsRemainingDays?: boolean;
  /** R-SCH-87 (V-234): a new item without an estimate holds a cost of 0, written at its creation; absent: its cost stays empty. */
  costStartsAtZero?: boolean;
  /** The manual lines of an item. */
  spread?: { entity: string; fields: { item: string; project?: string; month: string; amount: string; percent?: string } };
  /** A dimension whose value, when the item and its type give none, is suggested by the name of the type (R-BUD-04). */
  suggestFromTypeName?: string;
  /** R-SCH-57, R-SCH-58: the words of the notes a change of level writes on the items it cuts at the current month. */
  levelPast?: { noteHead?: string; completed?: string; cancelled?: string };
  /** F-SCH-15, R-SCH-99: the words of the budget of an item in its form: without amount ("--"), a negative cost, a currency without rate. */
  summary?: { none?: string; negative?: string; noRate?: string };
}

export interface CurrencyOptions {
  entity: string;
  fields: { rate: string; updatedOn?: string };
  /** The shared setting of the default (pivot) currency. */
  defaultSetting: string;
  /** The user setting of the currency amounts are shown in, per project ("P-1=CAD;P-2=USD"). */
  displaySetting?: string;
  /** Codes that can never be deleted (the currencies the pack delivers). */
  protectedCodes?: string[];
  /** R-VAR-60: the codes a form offers while the table holds no currency; without them, the protected codes. */
  deliveredCodes?: string[];
  /** The currency field of the project (the budget currency). */
  projectField?: string;
  /** Where a currency is used: its deletion is refused while any does. */
  usedBy?: { entity: string; field: string; label: string }[];
}

export interface OrderOptions {
  entity: string;
  fields: { number: string; project: string; supplier?: string; amount: string; currency?: string; status: string };
  statusList: string;
  /** The role of a status that closes an order (it no longer covers anything). */
  closedRole: string;
  lines: { entity: string; fields: { order: string; line: string; amount: string } };
}

export interface BudgetOptions {
  ledger: LedgerOptions;
  scenarios: ScenarioOptions;
  periods?: PeriodOptions;
  corrections?: CorrectionOptions;
  forecast?: ForecastOptions;
  currencies?: CurrencyOptions;
  orders?: OrderOptions;
  /** The rows of the budget grid and of the variance report. */
  tree?: TreeOptions;
  /** The totals and subtotals typed over what the lines add up (the difference is held by an adjustment row of the ledger). */
  adjustments?: AdjustmentOptions;
}

/**
 * The adjustments: rows of the ledger whose source has `sourceRole`. They
 * need ledger.fields.source, sourceReference (their scope), comments (their
 * reason) and target (the total typed).
 */
export interface AdjustmentOptions {
  /** The role, in ledger.sourceList, of the source of an adjustment row. */
  sourceRole: string;
  /** The 'value' dimension an adjustment is typed under (Tracker: the Budget Type); none = one adjustment per month. */
  type?: string;
  /** The role of the value of that dimension taken when the cell does not tell which one (reserved: never typed on an entry). */
  unknownRole?: string;
  /** The 'value' dimension whose reserved value holds the adjustments typed above the categories. */
  category?: string;
  /** The role of that reserved value. */
  adjustmentRole?: string;
  /** What ledger.fields.sourceReference holds: every type together, a subtotal, a total of the project (a value of `type` is the scope of that type). */
  scopes: { all: string; group: string; total: string };
  /** The fields that keep who typed the total, and when. */
  fields?: { updatedBy?: string; updatedOn?: string };
  /** How the journal of corrections names the adjustment of a subtotal and of a total (in the place of the work item). */
  journalKeys?: { group: string; total: string };
  /** How many adjustments off target a notice names (4 by default). */
  offTargetShown?: number;
}

/** The place, in the rows of a grid, of the adjustment of a subtotal (after every item of its level) and of the totals of the project (after every line). */
export const ADJUSTMENT_LEAF = '~ADJUSTMENT';
export const TOTAL_LINE = '#TOTAL';
/** The place of the adjustments of the computed total: beside the lines, after every one of them, under none (Dom_BudgetRows: "last, one ADJUSTMENT line per budget type"). Never stored. */
export const ADJUSTMENTS_LINE = '~TOTAL';

export interface TreeOptions {
  /** The dimensions the rows are grouped by, outermost first (the keys of the ledger dimensions). */
  levels: string[];
  /** Most columns of amounts a grid may show (C-BUD: 53 in the original); none = no limit. */
  maxColumns?: number;
  /** Months detailed one by one from the current month (12 by default). */
  detailedMonths?: number;
  /** The levels whose values follow the order of their list instead of the order of their text (Dom_BudgetRows.ItemSortKey: MANAGED before CAPITAL). */
  listOrder?: string[];
  /** The role of the list values that always come last at their level (the reserved ADJUSTMENT category). */
  lastRole?: string;
}

/** The way of spreading a list value stands for: by its role; blank or unknown spreads evenly (R-BUD-31). */
export function spreadKindOf(lists: ListLookup, forecast: ForecastOptions | undefined, value: unknown): SpreadKind {
  const list = forecast?.modeList;
  if (!list || !forecast?.modeRoles) return 'even';
  for (const kind of ['manual', 'start', 'end', 'even'] as const) {
    const role = forecast.modeRoles[kind];
    if (role && lists.hasRole(list, value, role)) return kind;
  }
  return 'even';
}

/** The list value of a way of spreading. */
export function spreadValueOf(lists: ListLookup, forecast: ForecastOptions | undefined, kind: SpreadKind): string | undefined {
  const role = forecast?.modeRoles?.[kind];
  return role && forecast?.modeList ? lists.withRole(forecast.modeList, role)[0]?.value : undefined;
}

export type ScenarioNature = 'computed' | 'actual' | 'snapshot' | 'plain';

/** What a scenario is, by the roles of its list value. */
export function scenarioNature(lists: ListLookup, scenarios: ScenarioOptions, value: unknown): ScenarioNature {
  if (lists.hasRole(scenarios.list, value, scenarios.roles.computed)) return 'computed';
  if (lists.hasRole(scenarios.list, value, scenarios.roles.actual)) return 'actual';
  if (scenarios.roles.snapshot && lists.hasRole(scenarios.list, value, scenarios.roles.snapshot)) return 'snapshot';
  return 'plain';
}

export function scenarioValue(lists: ListLookup, scenarios: ScenarioOptions, nature: Exclude<ScenarioNature, 'plain'>): string | undefined {
  const role = scenarios.roles[nature];
  return role ? lists.withRole(scenarios.list, role)[0]?.value : undefined;
}
