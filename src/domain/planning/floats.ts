// Float and critical path of one line (port of Dom_CpmPlan.ComputeFloats).
// R-PLN-24: the latest end a present step may reach without moving the latest
// date of its line, minus its date; a float of zero or less is critical.
import { CALENDAR_DAYS, type PlanCalendar } from './calendar';
import type { Net } from './forward';

export interface Floats { float: number[]; hasFloat: boolean[] }

/**
 * `present`: an open item of an active type with a date; `dates` its date, `duration` its lead
 * time (0 when it does not read). A passed-through node has no float and lasts nothing.
 */
export function computeFloats(
  net: Pick<Net, 'succs' | 'order'>, present: readonly boolean[], dates: readonly number[], duration: readonly number[], calendar: PlanCalendar = CALENDAR_DAYS,
): Floats {
  const n = present.length;
  const float = new Array<number>(n).fill(0);
  const hasFloat = new Array<boolean>(n).fill(false);
  let referenceEnd = 0;
  let anyPresent = false;
  for (let node = 0; node < n; node++) {
    if (!present[node]) continue;
    if (!anyPresent || dates[node]! > referenceEnd) referenceEnd = dates[node]!;
    anyPresent = true;
  }
  if (!anyPresent) return { float, hasFloat };
  const latestStart = new Array<number>(n).fill(0);
  for (let position = net.order.length - 1; position >= 0; position--) {
    const node = net.order[position]!;
    const successors = net.succs[node]!;
    let latestEnd = referenceEnd;
    if (successors.length > 0) {
      latestEnd = Number.POSITIVE_INFINITY;
      for (const next of successors) if (latestStart[next]! < latestEnd) latestEnd = latestStart[next]!;
    }
    if (present[node]) {
      latestStart[node] = calendar.add(latestEnd, -(duration[node] ?? 0));
      float[node] = calendar.between(dates[node]!, latestEnd);
      hasFloat[node] = true;
    } else {
      latestStart[node] = latestEnd;
    }
  }
  return { float, hasFloat };
}

/** C-PLN-15: critical at or under the threshold (0 day as delivered). */
export const isCritical = (hasFloat: boolean, float: number, threshold = 0): boolean => hasFloat && float <= threshold;
