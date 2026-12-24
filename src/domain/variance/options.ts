// What a configuration pack says of its variance report (`pack.features.variance`,
// architecture § 4): which sections it shows and in which order, their
// columns, how each measure reads, the levels of its tree, the settings that
// hold its thresholds and its filters. Nothing is named in the engine: the
// Tracker pack fills this with its "Budget Variance"; the workspace may
// change every part of it (the options are merged with its overrides).
import type { Cents } from '../util/money';
import { BAD_SIDES, MEASURE_FORMATS, type MeasureDef } from './report';

export const VARIANCE_FEATURE = 'variance';

/** R-VAR-45: the sections a report can show, in the order of the original. */
export const SECTION_IDS = ['lines', 'indicators', 'commitments', 'earned', 'orders', 'monthly'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** C-VAR-22, C-VAR-24, C-VAR-30, C-VAR-34, C-VAR-36, C-VAR-42: the measures of each section, in the order of the original. */
export const SECTION_MEASURES: Record<SectionId, readonly string[]> = {
  lines: ['bac', 'eac', 'ac', 'vac', 'etc'],
  indicators: ['spent', 'eacSpent', 'vacPct'],
  commitments: ['amount', 'how'],
  earned: ['pv', 'ev', 'acToDate', 'cv', 'sv', 'cpi', 'spi', 'tcpi', 'acCounted'],
  orders: ['committed', 'invoiced', 'left', 'status', 'supplier'],
  monthly: ['bac', 'forecast', 'actual', 'gap', 'events'],
};

const def = (format: MeasureDef['format'], bad: MeasureDef['bad'] = 'never'): MeasureDef => ({ format, bad });

/** C-VAR-37, C-VAR-47..52: how each measure reads and which side of it is unfavourable; the pack may change any of them. */
export const DEFAULT_MEASURES: Record<string, MeasureDef> = {
  'lines.bac': def('amount', 'negative'), 'lines.eac': def('amount', 'negative'), 'lines.ac': def('amount', 'negative'),
  'lines.vac': def('signed', 'negative'), 'lines.etc': def('dash', 'negative'),
  'indicators.spent': def('percent'), 'indicators.eacSpent': def('percent'), 'indicators.vacPct': def('signedPercent', 'negative'),
  'commitments.amount': def('amount', 'negative'), 'commitments.how': def('text'),
  // The rows of the commitments are measures of their own: each reads its way in the amount column.
  'commitments.open': def('amount', 'negative'), 'commitments.available': def('dash', 'negative'), 'commitments.leftToCommit': def('dash', 'negative'),
  'commitments.original': def('amount', 'negative'), 'commitments.changes': def('change'),
  'earned.pv': def('amount', 'negative'), 'earned.ev': def('amount', 'negative'), 'earned.acToDate': def('amount', 'negative'),
  'earned.cv': def('signed', 'negative'), 'earned.sv': def('signed', 'negative'),
  'earned.cpi': def('index', 'below1'), 'earned.spi': def('index', 'below1'), 'earned.tcpi': def('index', 'above1'), 'earned.acCounted': def('amount', 'negative'),
  'orders.committed': def('amount', 'negative'), 'orders.invoiced': def('amount', 'negative'), 'orders.left': def('amount', 'negative'),
  'orders.status': def('text'), 'orders.supplier': def('text'),
  'monthly.bac': def('amount', 'negative'), 'monthly.forecast': def('amount', 'negative'), 'monthly.actual': def('amount', 'negative'),
  'monthly.gap': def('signed', 'negative'), 'monthly.events': def('text'),
};

/** C-VAR-30: the rows of the commitments section, in the order of the original. */
export const COMMITMENT_ROWS = ['open', 'available', 'leftToCommit', 'original', 'changes'] as const;
export type CommitmentRow = (typeof COMMITMENT_ROWS)[number];

export const CHART_IDS = ['sCurve', 'bars'] as const;
export type ChartId = (typeof CHART_IDS)[number];

export interface VarianceOptions {
  sections: SectionId[];
  /** The columns of a section, in order; every measure of the section by default. */
  columns: Partial<Record<SectionId, string[]>>;
  /** The rows of the commitments section, in order; all of them by default. */
  commitmentRows: CommitmentRow[];
  /** "section.measure" → its format and its unfavourable side, over the defaults. */
  measures: Record<string, Partial<MeasureDef>>;
  /** C-VAR-17: the dimension whose values (the reserved ones aside) are the levels after the project, in the indicators and the earned value. */
  levelDimension?: string;
  tree: {
    /** C-VAR-19: outermost first: `line`, `item`, or a dimension of the ledger; the tree of the budget by default. */
    levels?: string[];
    /** C-VAR-16: only the entries whose value of this dimension is in its list are drawn (the totals keep them all). */
    gateDimension?: string;
    /** C-VAR-18: the values of this dimension that carry this role are adjustments: one line per value of `by`, last. */
    adjustment?: { dimension: string; role: string; by?: string };
    /** R-VAR-10: the dimensions drawn in the order of their list; the others are sorted. */
    listOrder?: string[];
  };
  /** C-VAR-35: a field of the work item that holds an entered progress (0 to 100): it replaces the estimate from time. Off when absent. */
  progressField?: string;
  alerts: {
    /** C-VAR-05, C-VAR-06: the settings that hold the thresholds; without them the defaults below apply. */
    amountSetting?: string;
    percentSetting?: string;
    amount: Cents;
    percent: number;
  };
  /** C-VAR-01..04: the settings the filters are kept in (shared with the budget screens for the project and the version). */
  filters: { projectSetting?: string; versionSetting?: string; totalSetting?: string; statusMonthSetting?: string };
  /** C-VAR-31, C-VAR-32, C-VAR-46. */
  caps: { excludedOrders: number; noRate: number; eventNote: number };
  /** The charts drawn above the sections, in order. */
  charts: ChartId[];
  /** The dimension of the bars of the variance chart; the level dimension by default. */
  chartDimension?: string;
  /** C-VAR-57, C-VAR-58: commands of other features offered in the toolbar and the menu of the report, when they exist (F-VAR-16). */
  links: string[];
  /** F-VAR-15: the view "Back" returns to when the reader did not come from another one. */
  backView?: string;
}

const strings = (value: unknown): string[] | undefined => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined);
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);
const count = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback);
const object = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** The options as the engine reads them: what the pack leaves out takes its default; undefined when the pack has no report. */
export function readVarianceOptions(raw: unknown): VarianceOptions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const given = raw as Record<string, unknown>;
  const sections = (strings(given.sections) ?? [...SECTION_IDS]).filter((id): id is SectionId => (SECTION_IDS as readonly string[]).includes(id));
  const columns: Partial<Record<SectionId, string[]>> = {};
  for (const [section, ids] of Object.entries(object(given.columns))) {
    const known = SECTION_MEASURES[section as SectionId];
    const kept = strings(ids)?.filter((id) => known?.includes(id));
    if (known && kept && kept.length > 0) columns[section as SectionId] = kept;
  }
  const measures: Record<string, Partial<MeasureDef>> = {};
  for (const [id, value] of Object.entries(object(given.measures))) {
    const { format, bad } = object(value);
    measures[id] = {
      ...(MEASURE_FORMATS.includes(format as MeasureDef['format']) ? { format: format as MeasureDef['format'] } : {}),
      ...(BAD_SIDES.includes(bad as MeasureDef['bad']) ? { bad: bad as MeasureDef['bad'] } : {}),
    };
  }
  const tree = object(given.tree);
  const adjustment = object(tree.adjustment);
  const alerts = object(given.alerts);
  const filters = object(given.filters);
  const caps = object(given.caps);
  return {
    sections, columns, measures,
    commitmentRows: (strings(given.commitmentRows) ?? [...COMMITMENT_ROWS]).filter((id): id is CommitmentRow => (COMMITMENT_ROWS as readonly string[]).includes(id)),
    levelDimension: text(given.levelDimension),
    tree: {
      levels: strings(tree.levels), gateDimension: text(tree.gateDimension), listOrder: strings(tree.listOrder),
      adjustment: text(adjustment.dimension) && text(adjustment.role) ? { dimension: text(adjustment.dimension)!, role: text(adjustment.role)!, by: text(adjustment.by) } : undefined,
    },
    progressField: text(given.progressField),
    alerts: {
      amountSetting: text(alerts.amountSetting), percentSetting: text(alerts.percentSetting),
      amount: count(alerts.amount, 0), percent: typeof alerts.percent === 'number' && alerts.percent >= 0 ? alerts.percent : 0,
    },
    filters: { projectSetting: text(filters.projectSetting), versionSetting: text(filters.versionSetting), totalSetting: text(filters.totalSetting), statusMonthSetting: text(filters.statusMonthSetting) },
    caps: { excludedOrders: count(caps.excludedOrders, 10), noRate: count(caps.noRate, 15), eventNote: count(caps.eventNote, 2000) },
    charts: (strings(given.charts) ?? [...CHART_IDS]).filter((id): id is ChartId => (CHART_IDS as readonly string[]).includes(id)),
    chartDimension: text(given.chartDimension),
    links: strings(given.links) ?? [],
    backView: text(given.backView),
  };
}

/** The definition of a measure of a section: the default of the engine, changed by the pack. */
export function measureDef(options: Pick<VarianceOptions, 'measures'>, section: SectionId, id: string): MeasureDef {
  const key = `${section}.${id}`;
  return { ...(DEFAULT_MEASURES[key] ?? def('text')), ...options.measures[key] };
}

/** The columns of a section, in the order the pack gives. */
export const sectionColumns = (options: Pick<VarianceOptions, 'columns'>, section: SectionId): readonly string[] => options.columns[section] ?? SECTION_MEASURES[section];
