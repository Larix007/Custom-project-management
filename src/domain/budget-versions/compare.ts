// Compare Versions (Tracker Dom_Baseline, R-PLN-40, R-BUD-84): two versions
// of the baseline item by item, differences only, the items of the newer
// version first and those only the older one had last; a report capped in
// length (C-PLN-28). Totals are integer cents: a difference is exact.
import type { Cents } from '../util/money';
import { formatCents } from '../util/money';
import type { SayVersion } from './messages';

/** C-PLN-28: the length the report of Compare Versions never passes before its closing line. */
export const MAX_REPORT_LENGTH = 900;

export interface CompareLine {
  key: string;
  label: string;
  previous: Cents;
  current: Cents;
}

export type Totals = Map<string, Cents>;

export function accumulate(totals: Totals, key: string, amount: Cents): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

/**
 * The changed items: those of the current version first, then those only the
 * previous one had; the unchanged ones are left out. `order` (key -> sort
 * text, compared byte by byte; a key without one last) puts them in the order
 * of the grid, equal texts in the order given.
 */
export function compareTotals(previous: Totals, current: Totals, labels?: ReadonlyMap<string, string>, order?: ReadonlyMap<string, string>): CompareLine[] {
  const lines: CompareLine[] = [];
  const add = (key: string): void => {
    const before = previous.get(key) ?? 0;
    const now = current.get(key) ?? 0;
    if (before !== now) lines.push({ key, label: labels?.get(key) ?? key, previous: before, current: now });
  };
  for (const key of current.keys()) add(key);
  for (const key of previous.keys()) if (!current.has(key)) add(key);
  if (!order) return lines;
  const sortText = (key: string): string => order.get(key) ?? `~${key}`;
  return lines.map((line, index) => ({ line, index })).sort((a, b) => {
    const x = sortText(a.line.key);
    const y = sortText(b.line.key);
    return x < y ? -1 : x > y ? 1 : a.index - b.index;
  }).map((held) => held.line);
}

export type Change = 'VER_ADDED' | 'VER_REMOVED' | 'VER_CHANGED';

export function changeOf(line: Pick<CompareLine, 'previous' | 'current'>): Change {
  if (line.previous === 0 && line.current !== 0) return 'VER_ADDED';
  return line.current === 0 && line.previous !== 0 ? 'VER_REMOVED' : 'VER_CHANGED';
}

/** "P/N 123 / MANAGED / TOOLING / 123 - Design": the segments in the order of the grid, the empty ones left out. */
export const compareItemLabel = (...segments: string[]): string => segments.filter((segment) => segment !== '').join(' / ');

const plain = (cents: Cents): string => formatCents(cents, { group: ',' });
const signed = (cents: Cents): string => (cents < 0 ? plain(cents) : `+${plain(cents)}`);

/** The report of Compare Versions: the head, one line per item while the length allows, how many are left. */
export function compareSummary(say: SayVersion, project: string, previous: number, current: number, lines: readonly CompareLine[], max = MAX_REPORT_LENGTH): string {
  if (lines.length === 0) return say('VER_NO_DIFFERENCE', { previous, current, project });
  const variance = lines.reduce((sum, line) => sum + line.current - line.previous, 0);
  let report = say('VER_COMPARE_HEAD', { project, previous, current, count: lines.length, variance: plain(variance) });
  let shown = 0;
  for (const line of lines) {
    const detail = say('VER_COMPARE_LINE', { change: say(changeOf(line)), label: line.label, previous: plain(line.previous), current: plain(line.current), variance: signed(line.current - line.previous) });
    if (report.length + detail.length > max) break;
    report += detail;
    shown += 1;
  }
  return shown < lines.length ? report + say('VER_COMPARE_MORE', { count: lines.length - shown }) : report;
}

/** V-232: what is not dated in each version (the items above count it); '' when neither holds any. */
export function notDatedNote(say: SayVersion, previous: number, current: number, previousNotDated: Cents, currentNotDated: Cents): string {
  if (previousNotDated === 0 && currentNotDated === 0) return '';
  return say('VER_COMPARE_NOT_DATED', { previous, current, previousAmount: plain(previousNotDated), currentAmount: plain(currentNotDated) });
}
