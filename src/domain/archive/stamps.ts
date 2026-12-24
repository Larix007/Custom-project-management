// The stamp of a deletion (R-IMP-89, C-IMP-54), ported from Dom_Deleted.SameStamp: the rows
// deleted in one gesture carry the same moment, give or take the last bits of a round trip
// through a workbook. Here a gesture marks its rows with one batch; a file of the former
// application only has the moments, so the rows it holds deleted are batched by them.
const DAY_MS = 86_400_000;
/** Days between the serial 0 of a workbook and 1970-01-01. */
const SERIAL_EPOCH = 25_569;
const TEXT = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?Z?$/;

/** C-IMP-54: two deletion stamps closer than this are one deletion (Dom_Deleted: half a second). */
export const SAME_STAMP_MS = 500;

/** The moment of a stamp in milliseconds: a serial of a workbook or "yyyy-mm-dd hh:mm:ss"; null when unreadable. */
export function stampMs(stamp: unknown): number | null {
  if (typeof stamp === 'number') return Number.isFinite(stamp) ? Math.round((stamp - SERIAL_EPOCH) * DAY_MS) : null;
  if (typeof stamp !== 'string') return null;
  const m = TEXT.exec(stamp.trim());
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0), Number((m[7] ?? '0').padEnd(3, '0')));
  return Number.isNaN(ms) ? null : ms;
}

/** R-IMP-89: true when both stamps are readable and less than the window apart; a blank matches nothing. */
export function sameStamp(a: unknown, b: unknown, windowMs: number = SAME_STAMP_MS): boolean {
  const first = stampMs(a);
  const second = stampMs(b);
  return first !== null && second !== null && Math.abs(first - second) < windowMs;
}

/**
 * The batch of each deletion stamp of a file: the stamps are walked in order of time and a stamp
 * joins the batch of the one before when they are the same deletion (R-IMP-89), so that what was
 * deleted together comes back together. An unreadable stamp is a batch of its own text.
 */
export function stampBatches(stamps: Iterable<unknown>, windowMs: number = SAME_STAMP_MS): (stamp: unknown) => string {
  const moments = [...new Set([...stamps].map(stampMs).filter((ms): ms is number => ms !== null))].sort((a, b) => a - b);
  const batchOf = new Map<number, number>();
  let anchor: number | null = null;
  for (const moment of moments) {
    if (anchor === null || moment - anchor >= windowMs) anchor = moment;
    batchOf.set(moment, anchor);
  }
  return (stamp) => {
    const moment = stampMs(stamp);
    return moment === null ? `?${String(stamp ?? '')}` : String(batchOf.get(moment) ?? moment);
  };
}
