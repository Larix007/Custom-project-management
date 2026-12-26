// What a gesture did to the cells (R-SMX-60..62 without their caps): how
// many were written, and each distinct reason of refusal once, with the
// number of cells it concerns ("12 cells: …").
import type { CellRefusal, EditKind } from './types';

export interface RefusalGroup {
  reason: string;
  count: number;
}

export interface EditReport {
  kind: EditKind;
  /** Cells written by the use case. */
  written: number;
  /** Cells that already held the value: nothing to write (R-APP-31). */
  unchanged: number;
  /** Cells refused, by the grid (read-only, unreadable entry) or by the use case. */
  refused: number;
  groups: RefusalGroup[];
  /** Values of a pasted block that fell outside the table. */
  clipped: number;
  /** Values that fell on a row that is not a record (a group header). */
  skipped: number;
  /** The words of the hosting view for what it was sent, in place of the lines of the grid. */
  said?: string;
}

/** Each distinct reason once, in the order met, with the number of cells it concerns (R-SMX-60, no cap). */
export function groupRefusals(refusals: readonly Pick<CellRefusal, 'reason'>[]): RefusalGroup[] {
  const groups = new Map<string, RefusalGroup>();
  for (const { reason } of refusals) {
    const group = groups.get(reason);
    if (group) group.count += 1;
    else groups.set(reason, { reason, count: 1 });
  }
  return Array.from(groups.values());
}

export interface ReportParts {
  kind: EditKind;
  /** Cells sent to the use case. */
  sent: number;
  unchanged: number;
  /** Refusals of the grid itself, before anything was sent. */
  local: readonly CellRefusal[];
  /** Refusals of the use case. */
  answered: readonly CellRefusal[];
  clipped?: number;
  skipped?: number;
  /** The hosting view asks first: nothing is written yet. */
  asked?: boolean;
  said?: string;
  /** The cells the use case really wrote, when it says so. */
  written?: number;
}

export function buildReport(parts: ReportParts): EditReport {
  const refusals = [...parts.local, ...parts.answered];
  return {
    kind: parts.kind, written: parts.asked ? 0 : parts.written ?? Math.max(0, parts.sent - parts.answered.length), unchanged: parts.unchanged, refused: refusals.length,
    ...(parts.said ? { said: parts.said } : {}), groups: groupRefusals(parts.said ? parts.local : refusals), clipped: parts.clipped ?? 0, skipped: parts.skipped ?? 0,
  };
}

/** True when the report has something to tell beyond "done": cells refused or left out. */
export function isWorthShowing(report: EditReport): boolean {
  return report.refused > 0 || report.clipped > 0 || report.skipped > 0;
}

export type ReportText = (key: string, params?: Record<string, unknown>) => string;

/** The lines of the report: what was written, then one line per reason ("N cells: reason"), then what was left out. */
export function reportLines(report: EditReport, t: ReportText): string[] {
  const lines: string[] = [];
  if (report.said) lines.push(...report.said.split('\n').filter((line) => line !== ''));
  else if (report.written > 0 || report.refused > 0) lines.push(t(`grid.report.${report.kind}`, { count: report.written }));
  for (const group of report.groups) {
    lines.push(group.count > 1 ? t('grid.report.cells', { count: group.count, reason: group.reason }) : group.reason);
  }
  if (report.clipped > 0) lines.push(t('grid.pasteClipped', { count: report.clipped }));
  if (report.skipped > 0) lines.push(t('grid.report.skipped', { count: report.skipped }));
  return lines;
}
