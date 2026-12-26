// What a Gantt chart draws, pure: the shapes of the rows and of the days a
// window shows (virtualised: nothing outside it is computed), in pixels of the
// window. The screen renders these shapes as SVG elements; the exports write
// the same shapes for the whole chart. R-PLN-47: a bar takes the colour of its
// state; a summary row the colour of the most advanced stage of each day.
import { bandLabel, ticksOf, type Scale } from './axis';
import { bySeverity, type Marker } from './markers';
import type { GanttColors } from './options';
import type { GanttRow } from './rows';
import { textColorOn } from '../util/colors';
import { segmentsOf } from './spans';

export type Part = 'bar' | 'start' | 'end' | 'link' | 'marker' | 'row';

export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; stroke?: string; strokeWidth?: number; rx?: number; row?: string; part?: Part; opacity?: number }
  | { kind: 'poly'; points: [number, number][]; fill: string; stroke?: string; strokeWidth?: number; row?: string; part?: Part; mark?: string }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; dash?: string; part?: 'today' | 'grid' }
  | { kind: 'path'; d: string; stroke: string; width: number; link?: string }
  | { kind: 'text'; x: number; y: number; text: string; fill: string; size: number; anchor?: 'start' | 'middle' | 'end'; bold?: boolean };

export interface SceneLink { from: string; to: string; critical: boolean }

export interface SceneInput {
  /** The rows as displayed, in order; null where the table shows a line that is not a row of the chart (a group header). */
  rows: readonly (GanttRow | null)[];
  markers: ReadonlyMap<string, readonly Marker[]>;
  links: readonly SceneLink[];
  /** Fill of each stage by rank (0: no stage). */
  stageColor(rank: number): string;
  colors: GanttColors;
  /** The day drawn at x = 0 of the whole chart, and pixels per day. */
  origin: number;
  zoom: number;
  rowHeight: number;
  today: number;
  /** The window: pixels scrolled and its size. */
  left: number;
  top: number;
  width: number;
  height: number;
  floats: boolean;
  floatText(days: number): string;
  /** The row under the pointer: its handles are drawn. */
  hover?: string;
  /** Handles are drawn for the rows that may be moved. */
  movable?(row: GanttRow): boolean;
}

/** Pixel of the start of a day, in the window. */
export const xOfDay = (day: number, origin: number, zoom: number, left: number): number => (day - origin) * zoom - left;
/** The day under a pixel of the window. */
export const dayAtX = (x: number, origin: number, zoom: number, left: number): number => Math.floor((x + left) / zoom + origin);

const MIN_BAR = 3;

export interface BarBox { x: number; w: number; y: number; h: number }

/** Where the bar of a row stands in the window (its end day included); a milestone is a box around its diamond. */
export function barBox(row: GanttRow, index: number, input: Pick<SceneInput, 'origin' | 'zoom' | 'rowHeight' | 'left' | 'top'>): BarBox | null {
  if (row.kind === 'none') return null;
  const y = index * input.rowHeight - input.top;
  const slim = row.level === 'root' || row.level === 'line';
  const h = Math.max(6, Math.round(input.rowHeight * (slim ? 0.36 : 0.56)));
  if (row.kind === 'milestone') {
    const r = Math.max(4, Math.min(8, input.rowHeight * 0.28));
    const cx = xOfDay(row.end + 0.5, input.origin, input.zoom, input.left);
    return { x: cx - r, w: 2 * r, y: y + input.rowHeight / 2 - r, h: 2 * r };
  }
  const x = xOfDay(row.start, input.origin, input.zoom, input.left);
  return { x, w: Math.max(MIN_BAR, xOfDay(row.end + 1, input.origin, input.zoom, input.left) - x), y: y + (input.rowHeight - h) / 2, h };
}

/** A finish-to-start link: out of the end of the first bar, into the start of the second, around it when it starts earlier. */
export function linkPath(from: BarBox, to: BarBox, rowHeight: number): string {
  const x1 = from.x + from.w;
  const y1 = from.y + from.h / 2;
  const x2 = to.x;
  const y2 = to.y + to.h / 2;
  const out = 8;
  if (x2 >= x1 + 2 * out) return `M${x1} ${y1}H${x1 + out}V${y2}H${x2}`;
  const mid = y2 > y1 ? to.y + to.h / 2 - rowHeight / 2 : to.y + to.h / 2 + rowHeight / 2;
  return `M${x1} ${y1}H${x1 + out}V${mid}H${x2 - out}V${y2}H${x2}`;
}

const arrow = (x: number, y: number): [number, number][] => [[x, y], [x - 6, y - 3.5], [x - 6, y + 3.5]];

/** The shapes of the body of the chart for the window. */
export function bodyScene(input: SceneInput): Shape[] {
  const { rows, colors, rowHeight, width, height } = input;
  const shapes: Shape[] = [];
  const first = Math.max(0, Math.floor(input.top / rowHeight));
  const last = Math.min(rows.length - 1, Math.ceil((input.top + height) / rowHeight));
  const bars: Shape[] = [];
  const marks: Shape[] = [];
  const texts: Shape[] = [];
  for (let index = first; index <= last; index++) {
    const row = rows[index];
    const y = index * rowHeight - input.top;
    if (row && (row.level === 'root' || row.level === 'line')) shapes.push({ kind: 'rect', x: 0, y, w: width, h: rowHeight, fill: row.level === 'root' ? colors.rootRow : colors.lineRow, row: row.id, part: 'row' });
    shapes.push({ kind: 'line', x1: 0, y1: y + rowHeight - 0.5, x2: width, y2: y + rowHeight - 0.5, stroke: colors.separator, width: 1, part: 'grid' });
    if (!row) continue;
    const box = barBox(row, index, input);
    if (row.baseline) {
      // R-PLN-51: the dark line of the baseline, under the bar.
      const x = xOfDay(row.baseline.start, input.origin, input.zoom, input.left);
      const w = Math.max(MIN_BAR, xOfDay(row.baseline.end + 1, input.origin, input.zoom, input.left) - x);
      if (x < width && x + w > 0) bars.push({ kind: 'rect', x, y: y + rowHeight - 5, w, h: 3, fill: colors.baseline });
    }
    if (box && box.x < width + 40 && box.x + box.w > -40) {
      if (row.spans) {
        for (const segment of segmentsOf(row.spans)) {
          const x = xOfDay(segment.start, input.origin, input.zoom, input.left);
          const w = Math.max(MIN_BAR, xOfDay(segment.end + 1, input.origin, input.zoom, input.left) - x);
          if (x < width && x + w > 0) bars.push({ kind: 'rect', x, y: box.y, w, h: box.h, fill: input.stageColor(segment.rank), rx: 2, row: row.id, part: 'bar' });
        }
      } else if (row.level === 'stage') {
        bars.push({ kind: 'rect', x: box.x, y: box.y, w: box.w, h: box.h, fill: input.stageColor(row.stage), rx: 2, row: row.id, part: 'bar' });
      } else {
        const state = row.state === 'rollup' ? 'normal' : row.state;
        const fill = colors.states[state].fill;
        const stroke = row.critical ? colors.critical : colors.states[state].text;
        if (row.kind === 'milestone') {
          const cx = box.x + box.w / 2;
          const cy = box.y + box.h / 2;
          const r = box.w / 2;
          bars.push({ kind: 'poly', points: [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], fill, stroke, strokeWidth: row.critical ? 2 : 1, row: row.id, part: 'bar', mark: 'milestone' });
        } else {
          bars.push({ kind: 'rect', x: box.x, y: box.y, w: box.w, h: box.h, fill, stroke, strokeWidth: row.critical ? 2 : 0.75, rx: 3, row: row.id, part: 'bar' });
          if (input.hover === row.id && row.level === 'item' && (input.movable?.(row) ?? false)) {
            const grip = Math.min(6, box.w / 3);
            bars.push({ kind: 'rect', x: box.x, y: box.y, w: grip, h: box.h, fill: stroke, opacity: 0.35, row: row.id, part: 'start' });
            bars.push({ kind: 'rect', x: box.x + box.w - grip, y: box.y, w: grip, h: box.h, fill: stroke, opacity: 0.35, row: row.id, part: 'end' });
          }
        }
        if (input.hover === row.id && row.level === 'item' && (input.movable?.(row) ?? false)) {
          const cx = box.x + box.w + 8;
          const cy = box.y + box.h / 2;
          bars.push({ kind: 'poly', points: [[cx - 4, cy - 4], [cx + 4, cy - 4], [cx + 4, cy + 4], [cx - 4, cy + 4]], fill: colors.link, row: row.id, part: 'link', mark: 'handle' });
        }
        if (input.floats && row.float !== null && row.level === 'item') {
          texts.push({ kind: 'text', x: box.x + box.w + (input.hover === row.id ? 18 : 6), y: box.y + box.h / 2 + 4, text: input.floatText(row.float), fill: row.critical ? colors.critical : colors.darkText, size: 11 });
        }
      }
    }
    // R-PLN-49: the marks of the milestones of the row, the most severe above.
    for (const mark of bySeverity(input.markers.get(row.id) ?? [])) {
      const cx = xOfDay(mark.day + 0.5, input.origin, input.zoom, input.left);
      if (cx < -12 || cx > width + 12) continue;
      const cy = y + rowHeight / 2;
      const r = Math.max(5, Math.min(8, rowHeight * 0.3));
      const key = mark.state === 'done' || mark.state === 'late' || mark.state === 'soon' || mark.state === 'open' ? mark.state : 'other';
      marks.push({
        kind: 'poly', points: [[cx, cy - r], [cx + r, cy + r * 0.8], [cx - r, cy + r * 0.8]], fill: colors.markers[key],
        stroke: mark.missing ? colors.missing : textColorOn(colors.markers[key], colors.darkText) === '#ffffff' ? colors.markers[key] : colors.darkText,
        strokeWidth: mark.missing ? 2.5 : 0.75, row: row.id, part: 'marker', mark: mark.id,
      });
    }
  }
  // Links: every link that touches or crosses the rows of the window.
  if (input.links.length > 0) {
    const at = new Map<string, number>();
    rows.forEach((row, index) => { if (row && row.level === 'item') at.set(row.itemId, index); });
    for (const link of input.links) {
      const a = at.get(link.from);
      const b = at.get(link.to);
      if (a === undefined || b === undefined || Math.max(a, b) < first || Math.min(a, b) > last) continue;
      const from = barBox(rows[a]!, a, input);
      const to = barBox(rows[b]!, b, input);
      if (!from || !to || Math.max(from.x + from.w, to.x) < -20 || Math.min(from.x, to.x) > width + 20) continue;
      const stroke = link.critical ? colors.critical : colors.link;
      shapes.push({ kind: 'path', d: linkPath(from, to, rowHeight), stroke, width: link.critical ? 1.75 : 1.1, link: `${link.from}>${link.to}` });
      shapes.push({ kind: 'poly', points: arrow(to.x, to.y + to.h / 2), fill: stroke });
    }
  }
  shapes.push(...bars, ...marks, ...texts);
  // R-PLN-46: today, a thick line over everything.
  const todayX = xOfDay(input.today + 0.5, input.origin, input.zoom, input.left);
  if (todayX >= 0 && todayX <= width) shapes.push({ kind: 'line', x1: todayX, y1: 0, x2: todayX, y2: height, stroke: colors.today, width: 2, part: 'today' });
  return shapes;
}

export interface AxisInput { scale: Scale; origin: number; zoom: number; left: number; width: number; bandHeight: number; headerHeight: number; colors: GanttColors; months?: readonly string[]; today: number; /** 1 = Monday … 7 = Sunday: the first day of a week column (the preference of the user); Monday when absent. */ firstWeekday?: number }

/** The header of the window: the band (months or years) and the columns of the scale; `grid` holds the vertical lines of the body. */
export function axisScene(input: AxisInput): { header: Shape[]; grid: number[] } {
  const { scale, origin, zoom, left, width, colors } = input;
  const header: Shape[] = [{ kind: 'rect', x: 0, y: 0, w: width, h: input.headerHeight, fill: colors.header }];
  const grid: number[] = [];
  const from = dayAtX(0, origin, zoom, left);
  const to = dayAtX(width, origin, zoom, left);
  const ticks = ticksOf(scale, from, to, input.months, undefined, input.firstWeekday);
  const top = scale === 'year' ? 0 : input.bandHeight;
  let band = null as { x: number; label: string } | null;
  const closeBand = (): void => {
    if (band && band.label !== '') header.push({ kind: 'text', x: Math.max(4, band.x + 4), y: input.bandHeight - 7, text: band.label, fill: '#ffffff', size: 11, bold: true });
  };
  ticks.forEach((tick, index) => {
    const x = xOfDay(tick.start, origin, zoom, left);
    const next = xOfDay(tick.next, origin, zoom, left);
    if (x >= 0) grid.push(x);
    if (x >= 0) header.push({ kind: 'line', x1: x, y1: top, x2: x, y2: input.headerHeight, stroke: '#ffffff', width: 0.5, part: 'grid' });
    if (next - x >= 16) header.push({ kind: 'text', x: (x + next) / 2, y: (top + input.headerHeight) / 2 + 4, text: tick.label, fill: '#ffffff', size: 11, anchor: 'middle' });
    if (tick.band !== null || index === 0) {
      closeBand();
      // The first band of a window is named even when it started before it.
      band = { x: index === 0 ? Math.max(0, x) : x, label: tick.band ?? bandLabel(tick.start, scale, input.months) };
      if (tick.band !== null && index > 0) header.push({ kind: 'line', x1: x, y1: 0, x2: x, y2: input.bandHeight, stroke: '#ffffff', width: 0.5, part: 'grid' });
    }
  });
  closeBand();
  const todayX = xOfDay(input.today + 0.5, origin, zoom, left);
  if (todayX >= 0 && todayX <= width) header.push({ kind: 'line', x1: todayX, y1: input.headerHeight - 6, x2: todayX, y2: input.headerHeight, stroke: colors.today, width: 3, part: 'today' });
  return { header, grid };
}
