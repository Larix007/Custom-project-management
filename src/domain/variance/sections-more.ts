// The other sections of the variance report (R-VAR-21..25, R-VAR-35..40,
// R-VAR-45, C-VAR-33, C-VAR-34, C-VAR-36, C-VAR-37, C-VAR-42..46): the earned value, the orders, the monthly variance,
// then the information line and the whole report in the order the pack gives.
import { formatDecimal } from '../util/decimal';
import { flaggedCount, legendRule } from './alerts';
import { costIndex, costVariance, scheduleIndex, scheduleVariance, toCompleteIndex, type EarnedLevel } from './earned';
import { noTotals } from './entries';
import type { SectionId, VarianceOptions } from './options';
import { isOverInvoiced, orderStatus, orderTotals, remaining, type Commitment } from './orders';
import type { Report, ReportCell, ReportRow, ReportSection } from './report';
import { commitmentsSection, hasBaseline, indicatorsSection, linesSection, sectionOf, type ReportData, type Words } from './sections';

/** R-VAR-35..37, C-VAR-36, C-VAR-37: the earned value by level and the notes that say how it is estimated. */
export function earnedSection(data: ReportData, options: VarianceOptions, words: Words): ReportSection | null {
  const earned = data.earned;
  if (!earned) return null;
  const known = earned.hasBaseline;
  const rows = earned.levels.map((level: EarnedLevel): ReportRow => {
    const cells: Record<string, ReportCell> = { acToDate: { value: level.ac }, acCounted: { value: level.acCounted } };
    // R-VAR-36: without a baseline, only the actuals show.
    if (known) {
      Object.assign(cells, {
        pv: { value: level.pv }, ev: { value: level.ev }, cv: { value: costVariance(level) }, sv: { value: scheduleVariance(level) },
        cpi: { value: costIndex(level) }, spi: { value: scheduleIndex(level) }, tcpi: { value: toCompleteIndex(level) },
      });
    }
    return { key: `level:${level.key}`, kind: 'level', label: level.key === '' ? words.say('variance.row.project') : words.levelValue(level.key), depth: 0, bold: level.key === '', cells };
  });
  const notes = [
    words.say(earned.chosen ? 'variance.note.status.chosen' : 'variance.note.status.default', { month: words.month(earned.statusMonth) }),
    words.say('variance.note.acToDate'),
    words.say(data.enteredProgress ? 'variance.note.entered' : 'variance.note.estimated'),
    words.say('variance.note.completed'),
    words.say('variance.note.plannedWindow'),
    ...(data.enteredProgress ? [] : [words.say('variance.note.datesAlone')]),
    words.say('variance.note.unknown', { count: earned.unknownCount, baseline: words.money(earned.unknownBac), actuals: words.money(earned.unknownAc) }),
  ];
  if (earned.undatedBac !== 0) notes.push(words.say('variance.note.undated', { amount: words.money(earned.undatedBac) }));
  if (earned.unlinkedBac !== 0) notes.push(words.say('variance.note.unlinked', { amount: words.money(earned.unlinkedBac) }));
  if (!known) notes.push(words.say('variance.note.noPv'));
  return sectionOf(options, 'earned', words, rows, notes);
}

function orderRow(row: Commitment, words: Words, child: boolean, index: number): ReportRow {
  const status = orderStatus(row);
  const over = isOverInvoiced(row) && !row.outside;
  const cells: Record<string, ReportCell> = {
    invoiced: { value: row.invoiced },
    status: { value: words.say(`variance.status.${status}`, { currency: row.currency }), tone: over ? 'bad' : undefined },
  };
  // R-VAR-22: nothing was committed outside the lines: an amount there would read as a line of the order.
  if (!row.outside) cells.committed = { value: row.committed ?? 0 };
  // R-VAR-23: the remainder of an order in another currency would subtract units.
  if (row.comparable && !row.outside) cells.left = { value: remaining(row), tone: over ? 'bad' : undefined };
  if (!child) cells.supplier = { value: row.supplier };
  const label = !child ? row.number : row.outside ? words.say('variance.row.outside') : words.value('line', row.line);
  return {
    key: child ? `order:${row.orderId}:${row.outside ? '#outside' : row.line}:${index}` : `order:${row.orderId}`, kind: child ? (row.outside ? 'outside' : 'orderLine') : 'order',
    label, depth: child ? 1 : 0, bold: !child, cells, targets: [{ kind: 'order', id: row.orderId }],
  };
}

/** R-VAR-21..25, C-VAR-33, C-VAR-34: committed against invoiced, order by order, then what sits under no order. */
export function ordersSection(data: ReportData, options: VarianceOptions, words: Words): ReportSection | null {
  const commitments = data.commitments;
  if (!commitments) return null;
  const rows: ReportRow[] = [];
  for (const order of commitments.rows) {
    rows.push(orderRow(order, words, false, 0));
    (order.children ?? []).forEach((child, index) => rows.push(orderRow(child, words, true, index)));
  }
  if (commitments.rows.length === 0) rows.push({ key: '#none', kind: 'notice', label: words.say('variance.row.noOrder'), depth: 0, muted: true, italic: true, cells: {} });
  const totals = orderTotals(commitments.rows);
  rows.push({
    key: '#ordersTotal', kind: 'total', label: words.say('variance.row.ordersTotal'), depth: 0, bold: true,
    cells: { committed: { value: totals.committed }, invoiced: { value: totals.invoiced }, left: { value: totals.committed - totals.invoiced } },
  });
  rows.push({ key: '#withoutOrder', kind: 'measure', label: words.say('variance.row.withoutOrder'), depth: 0, cells: { committed: { value: commitments.withoutOrder } } });
  if (commitments.unknownOrder !== 0) {
    rows.push({ key: '#unknownOrder', kind: 'measure', label: words.say('variance.row.unknownOrder'), depth: 0, cells: { committed: { value: commitments.unknownOrder, tone: 'bad' } } });
  }
  return sectionOf(options, 'orders', words, rows, []);
}

/** R-VAR-38..40, R-VAR-42, C-VAR-42..46: the months, the gap of each, the months over a threshold, their events. */
export function monthlySection(data: ReportData, options: VarianceOptions, words: Words): ReportSection {
  const rows = data.months.map((month): ReportRow => {
    const events = data.events.get(month.month);
    const cells: Record<string, ReportCell> = {
      bac: { value: month.baseline }, forecast: { value: month.forecast }, actual: { value: month.actual },
      // R-VAR-39: a month that cannot be judged yet is drawn muted and never flagged; a flagged gap is red whatever its sign.
      gap: { value: month.gap, tone: month.flagged ? 'alert' : month.eligible ? undefined : 'muted', bad: 'never' },
    };
    if (events && events.count > 0) cells.events = { value: words.say('variance.events', { count: events.count }), hint: events.note };
    return { key: `month:${month.month}`, kind: 'month', label: words.month(month.month), depth: 0, muted: !month.eligible, cells, targets: [{ kind: 'month', id: month.month }] };
  });
  const notes: string[] = [];
  if (rows.length === 0) notes.push(words.say('variance.note.noMonth'));
  if (data.undated) {
    notes.push(words.say('variance.note.undatedMonths', { baseline: words.money(data.undated.baseline), forecast: words.money(data.undated.forecast), actual: words.money(data.undated.actual) }));
  }
  return sectionOf(options, 'monthly', words, rows, notes);
}

/** R-VAR-45: how many months are flagged: "no month", "1 month", "n months". */
export const monthsCountText = (count: number, words: Words): string => (count <= 0 ? words.say('variance.months.none') : words.say('variance.months', { count }));

/** R-VAR-45: the legend of the alerts: the thresholds in force and the months over them. */
export function legendText(data: Pick<ReportData, 'limits' | 'months'>, words: Words): string {
  const rule = legendRule(data.limits);
  if (rule === 'off') return words.say('variance.legend.off');
  const percent = formatDecimal(data.limits.percent);
  return words.say(`variance.legend.${rule}`, { amount: words.money(data.limits.amount), percent, months: monthsCountText(flaggedCount(data.months), words) });
}

/** R-VAR-45, R-VAR-47: the information line, part by part. */
export function infoParts(data: ReportData, options: VarianceOptions, words: Words): string[] {
  const parts = [words.say('variance.info.project', { project: data.project.label }), words.say('variance.info.currency', { currency: data.currency })];
  if (data.hasVersions) parts.push(data.version === 0 ? words.say('variance.info.noReference') : words.say('variance.info.reference', { version: data.version }));
  if (options.sections.includes('lines')) parts.push(words.say(data.showTotal ? 'variance.info.totalShown' : 'variance.info.totalHidden'));
  if (data.earned) parts.push(words.say('variance.info.statusMonth', { month: words.month(data.earned.statusMonth) }));
  if (data.noRate !== '') parts.push(data.noRate);
  if (options.sections.includes('monthly')) parts.push(legendText(data, words));
  return parts;
}

const BUILDERS: Record<SectionId, (data: ReportData, options: VarianceOptions, words: Words) => ReportSection | null> = {
  lines: linesSection, indicators: indicatorsSection, commitments: commitmentsSection, earned: earnedSection, orders: ordersSection, monthly: monthlySection,
};

/** R-VAR-45: the report: its title, its information line, its sections in the order the pack gives. */
export function buildReport(data: ReportData, options: VarianceOptions, words: Words): Report {
  const sections: ReportSection[] = [];
  for (const id of options.sections) {
    const section = BUILDERS[id](data, options, words);
    if (section) sections.push(section);
  }
  return { title: data.title, info: infoParts(data, options, words), sections };
}

/** A report with nothing in it: the frame every reader gets before a project holds an amount. */
export const emptyData = (title: string, project: { id: string; label: string }, currency: string, currentMonth: ReportData['currentMonth']): ReportData => ({
  title, project, currency, hasVersions: false, version: 0, showTotal: false, totals: noTotals(), lines: [], indicators: [], cancelledActuals: 0,
  hasOrders: false, commitments: null, changes: { originalVersion: 0, originalBudget: null, referenceVersion: 0, referenceApplied: false, revisions: 0 },
  earned: null, enteredProgress: false, months: [], undated: null, limits: { amount: 0, percent: 0n }, currentMonth, events: new Map(), noRate: '',
});

export { hasBaseline };
