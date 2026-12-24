// The spans a summary row draws (port of the rollup rules of Dom_GanttBar,
// R-PLN-45): one [first day, last day] per stage rank (0 = no stage), the most
// advanced stage that overlaps a period, the order of the types and the
// colours read from the configuration (C-PLN-38).

export interface Spans {
  /** By rank (0..count): the first day of the span, 0 when the rank has none. */
  starts: number[];
  ends: number[];
}

export const newSpans = (stageCount: number): Spans => ({
  starts: new Array<number>(Math.max(0, stageCount) + 1).fill(0), ends: new Array<number>(Math.max(0, stageCount) + 1).fill(0),
});

/** Widens the span of a rank with a bar; a rank the chart does not know is ignored. */
export function addToSpan(spans: Spans, rank: number, start: number, end: number): void {
  if (!Number.isInteger(rank) || rank < 0 || rank >= spans.starts.length) return;
  if (spans.starts[rank] === 0 || start < spans.starts[rank]!) spans.starts[rank] = start;
  if (spans.ends[rank] === 0 || end > spans.ends[rank]!) spans.ends[rank] = end;
}

export const hasSpan = (spans: Spans, rank: number): boolean => rank >= 0 && rank < spans.ends.length && spans.ends[rank]! > 0;

/** The first and the last day over every rank; null when nothing is dated. */
export function extentOf(spans: Spans): { start: number; end: number } | null {
  let start = 0;
  let end = 0;
  for (let rank = 0; rank < spans.ends.length; rank++) {
    if (spans.ends[rank]! <= 0) continue;
    if (start === 0 || spans.starts[rank]! < start) start = spans.starts[rank]!;
    if (spans.ends[rank]! > end) end = spans.ends[rank]!;
  }
  return end > 0 ? { start, end } : null;
}

/** R-PLN-45: the most advanced stage (highest rank) whose span overlaps the period; -1 when none does. */
export function groupAt(spans: Spans, columnStart: number, nextStart: number): number {
  for (let rank = spans.ends.length - 1; rank >= 0; rank--) {
    if (spans.ends[rank]! > 0 && spans.starts[rank]! < nextStart && spans.ends[rank]! >= columnStart) return rank;
  }
  return -1;
}

/**
 * The segments a summary row draws on a continuous axis: each day belongs to the most advanced stage that
 * covers it (the rule of `groupAt` at the precision of a day), in order of time.
 */
export function segmentsOf(spans: Spans): { rank: number; start: number; end: number }[] {
  const cuts = new Set<number>();
  for (let rank = 0; rank < spans.ends.length; rank++) {
    if (spans.ends[rank]! <= 0) continue;
    cuts.add(spans.starts[rank]!);
    cuts.add(spans.ends[rank]! + 1);
  }
  const days = [...cuts].sort((a, b) => a - b);
  const out: { rank: number; start: number; end: number }[] = [];
  for (let index = 0; index + 1 < days.length; index++) {
    const rank = groupAt(spans, days[index]!, days[index]! + 1);
    if (rank < 0) continue;
    const last = out[out.length - 1];
    if (last && last.rank === rank && last.end + 1 === days[index]!) last.end = days[index + 1]! - 1;
    else out.push({ rank, start: days[index]!, end: days[index + 1]! - 1 });
  }
  return out;
}

/** R-PLN-45: a stage of rank 0 or without a name reads as "no stage". */
export const stageLabel = (rank: number, name: string, noStage: string): string => (rank <= 0 || name.trim() === '' ? noStage : name);

/** R-PLN-44: known types first by their order, then by name; unknown types after, by name (case ignored). */
export function compareTypes(leftKnown: boolean, leftOrder: number, leftName: string, rightKnown: boolean, rightOrder: number, rightName: string): number {
  if (leftKnown && !rightKnown) return -1;
  if (rightKnown && !leftKnown) return 1;
  if (leftKnown && leftOrder < rightOrder) return -1;
  if (leftKnown && leftOrder > rightOrder) return 1;
  const a = leftName.toUpperCase();
  const b = rightName.toUpperCase();
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface Rgb { r: number; g: number; b: number }

/** C-PLN-38: "#RRGGBB" (the "#" may be left out); null when it does not read. */
export function hexToRgb(text: unknown): Rgb | null {
  if (typeof text !== 'string') return null;
  const hex = text.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
}

export const rgbText = (color: Rgb): string => `#${[color.r, color.g, color.b].map((part) => part.toString(16).padStart(2, '0')).join('')}`;

/** C-PLN-38: the colour of a stage, or the fallback when its colour does not read. */
export function colorOr(text: unknown, fallback: string): string {
  const color = hexToRgb(text);
  return color ? rgbText(color) : fallback;
}

/** R-PLN-45: white text on a dark fill (299 R + 587 G + 114 B under 128000), the dark text otherwise. */
export function textColorOn(fill: string, darkText: string): string {
  const color = hexToRgb(fill);
  if (!color) return darkText;
  return color.r * 299 + color.g * 587 + color.b * 114 < 128000 ? '#ffffff' : darkText;
}
