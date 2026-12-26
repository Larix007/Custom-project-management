// The drawing of the Gantt chart: the shapes of a window (rows and days are
// virtualised), the axis, the export as one SVG document, and the cost of
// 5,000 bars (architecture § 8 bis A: smooth, measured).
import { describe, expect, it } from 'vitest';
import { DEFAULT_COLORS, onDarkScreen } from '../../../src/domain/gantt/options';
import { buildRows, type GanttRow, type ItemSource } from '../../../src/domain/gantt/rows';
import { axisScene, barBox, bodyScene, dayAtX, linkPath, xOfDay, type SceneInput, type Shape } from '../../../src/domain/gantt/scene';
import { hexToRgb } from '../../../src/domain/util/colors';
import { exportSvg } from '../../../src/domain/gantt/svg';

const LEVELS = { root: true, line: true, item: true, stages: false, markers: true, subItems: false };
const item = (id: string, index: number, more: Partial<ItemSource> = {}): ItemSource => ({
  id, projectId: 'P1', lineKey: 'T:x1', lineLabel: 'PN-1', upper: false, label: id, known: true, order: index, stage: 1, status: 'Open', kind: 'bar', state: 'normal',
  start: 1000 + index * 10, end: 1008 + index * 10, closed: false, critical: false, float: null, baseline: null, seq: index, subs: [], ...more,
});
const build = (items: ItemSource[]): GanttRow[] => buildRows({
  items, projectLabel: (id) => id, stages: [{ rank: 1, name: 'Design', color: '#123456', lowerLevels: true }], levels: LEVELS, showClosed: true, critical: true, order: 'type',
}).rows;
const scene = (rows: readonly (GanttRow | null)[], more: Partial<SceneInput> = {}): Shape[] => bodyScene({
  rows, markers: new Map(), links: [], stageColor: () => '#123456', colors: DEFAULT_COLORS, origin: 990, zoom: 10, rowHeight: 30, today: 1015, left: 0, top: 0, width: 800, height: 300,
  floats: false, floatText: (days) => `${days} d`, ...more,
});
const of = (shapes: Shape[], row: string, part?: string): Shape[] => shapes.filter((shape) => (shape.kind === 'rect' || shape.kind === 'poly') && shape.row === row && (part === undefined || shape.part === part));

describe('geometry', () => {
  it('F-PLN-27 places a day on the axis and reads it back', () => {
    expect(xOfDay(1000, 990, 10, 0)).toBe(100);
    expect(xOfDay(1000, 990, 10, 40)).toBe(60);
    expect(dayAtX(60, 990, 10, 40)).toBe(1000);
    expect(dayAtX(69.9, 990, 10, 40)).toBe(1000);
  });

  it('F-PLN-27 draws a bar from its start to the end of its last day, never thinner than a few pixels', () => {
    const [, , first] = build([item('A', 0)]);
    expect(barBox(first!, 2, { origin: 990, zoom: 10, rowHeight: 30, left: 0, top: 0 })).toMatchObject({ x: 100, w: 90 });
    expect(barBox(first!, 2, { origin: 990, zoom: 0.05, rowHeight: 30, left: 0, top: 0 })!.w).toBe(3);
    expect(barBox({ ...first!, kind: 'none' }, 2, { origin: 990, zoom: 10, rowHeight: 30, left: 0, top: 0 })).toBeNull();
  });

  it('F-PLN-27 routes a link out of the end of a bar into the start of the next, around it when it starts earlier', () => {
    expect(linkPath({ x: 0, w: 50, y: 10, h: 10 }, { x: 100, w: 50, y: 40, h: 10 }, 30)).toBe('M50 15H58V45H100');
    expect(linkPath({ x: 0, w: 50, y: 10, h: 10 }, { x: 20, w: 50, y: 40, h: 10 }, 30).split('V')).toHaveLength(3);
  });
});

describe('shapes of the window', () => {
  const rows = build([
    item('A', 0, { critical: true, float: 0, baseline: { start: 995, end: 1003 } }), item('B', 1, { state: 'overdue', float: 4 }),
    item('M', 2, { kind: 'milestone', start: 1030, end: 1030 }), item('N', 3, { kind: 'none', start: 0, end: 0 }),
  ]);

  it('F-PLN-27, F-PLN-29, F-PLN-30, R-PLN-47 draws a bar per dated row in the colour of its state, a diamond for a milestone, nothing without a date', () => {
    const shapes = scene(rows);
    expect(of(shapes, 'i:A', 'bar')).toHaveLength(1);
    expect(of(shapes, 'i:B', 'bar')[0]).toMatchObject({ kind: 'rect', fill: DEFAULT_COLORS.states.overdue.fill });
    expect(of(shapes, 'i:M', 'bar')[0]!.kind).toBe('poly');
    expect(of(shapes, 'i:N', 'bar')).toHaveLength(0);
  });

  it('F-PLN-28 draws the summary rows in the colours of the stages of their items', () => {
    const shapes = scene(rows);
    expect(of(shapes, 'p:P1', 'bar').some((shape) => shape.kind === 'rect' && shape.fill === '#123456')).toBe(true);
    expect(of(shapes, 'l:T:x1', 'bar').length).toBeGreaterThan(0);
  });

  it('F-PLN-31, R-PLN-50 outlines the critical bars and colours the links between two critical items', () => {
    const shapes = scene(rows, { links: [{ from: 'A', to: 'B', critical: true }, { from: 'B', to: 'M', critical: false }] });
    expect(of(shapes, 'i:A', 'bar')[0]).toMatchObject({ stroke: DEFAULT_COLORS.critical });
    expect(of(shapes, 'i:B', 'bar')[0]).not.toMatchObject({ stroke: DEFAULT_COLORS.critical });
    const paths = shapes.filter((shape) => shape.kind === 'path');
    expect(paths.map((path) => (path.kind === 'path' ? [path.link, path.stroke] : []))).toEqual([['A>B', DEFAULT_COLORS.critical], ['B>M', DEFAULT_COLORS.link]]);
  });

  it('F-PLN-32, R-PLN-51 draws the baseline as a dark line under the bar of the rows that have one', () => {
    const lines = scene(rows).filter((shape) => shape.kind === 'rect' && shape.fill === DEFAULT_COLORS.baseline);
    // The item, and the envelope on its line and on its project.
    expect(lines).toHaveLength(3);
    expect(lines.some((shape) => shape.kind === 'rect' && shape.x === 50 && shape.w === 90)).toBe(true);
  });

  it('F-PLN-33 draws the line of today, and the float beside the bars when it is asked', () => {
    const shapes = scene(rows, { floats: true });
    const today = shapes.filter((shape) => shape.kind === 'line' && shape.part === 'today');
    expect(today).toHaveLength(1);
    // In the middle of its day.
    expect(today[0]).toMatchObject({ x1: 255, stroke: DEFAULT_COLORS.today });
    expect(shapes.filter((shape) => shape.kind === 'text').map((shape) => (shape.kind === 'text' ? shape.text : ''))).toEqual(expect.arrayContaining(['0 d', '4 d']));
    expect(scene(rows).some((shape) => shape.kind === 'text')).toBe(false);
  });

  it('F-PLN-30, C-PLN-40 draws the milestones of a row as marks in the colour of their state, framed when a required item is missing', () => {
    const markers = new Map([['l:T:x1', [
      { rowId: 'l:T:x1', id: 'M1', name: 'Gate', day: 1020, state: 'late' as const, missing: true },
      { rowId: 'l:T:x1', id: 'M2', name: 'Go', day: 1040, state: 'done' as const, missing: false },
    ]]]);
    const marks = scene(rows, { markers }).filter((shape) => shape.kind === 'poly' && shape.part === 'marker');
    expect(marks.map((shape) => (shape.kind === 'poly' ? [shape.mark, shape.fill, shape.stroke === DEFAULT_COLORS.missing] : []))).toEqual([
      ['M2', DEFAULT_COLORS.markers.done, false], ['M1', DEFAULT_COLORS.markers.late, true],
    ]);
  });

  it('draws the handles of the row under the pointer when it may be moved, and of no other', () => {
    const shapes = scene(rows, { hover: 'i:A', movable: (row) => row.level === 'item' });
    expect(['start', 'end', 'link'].map((part) => of(shapes, 'i:A', part).length)).toEqual([1, 1, 1]);
    expect(of(shapes, 'i:B', 'link')).toHaveLength(0);
    expect(of(scene(rows, { hover: 'i:A', movable: () => false }), 'i:A', 'link')).toHaveLength(0);
  });

  it('draws only what the window shows: the rows scrolled away and the days off screen cost nothing', () => {
    expect(of(scene(rows, { top: 5 * 30 }), 'i:A')).toHaveLength(0);
    expect(of(scene(rows, { left: 5000 }), 'i:A', 'bar')).toHaveLength(0);
    // A line of the table that is not a row of the chart leaves its place empty.
    expect(of(scene([null, ...rows]), 'i:A', 'bar')[0]).toMatchObject({ y: expect.any(Number) });
  });
});

describe('axis and export', () => {
  it('F-PLN-33 heads the axis with the periods of the window and their band', () => {
    const axis = axisScene({ scale: 'month', origin: 46000, zoom: 2.4, left: 30, width: 600, bandHeight: 20, headerHeight: 44, colors: DEFAULT_COLORS, today: 46100 });
    const texts = axis.header.filter((shape) => shape.kind === 'text').map((shape) => (shape.kind === 'text' ? shape.text : ''));
    expect(texts).toEqual(expect.arrayContaining(['2025', '2026', 'Dec', 'Jan']));
    expect(axis.grid.length).toBeGreaterThan(5);
    expect(axis.grid.every((x) => x >= 0 && x <= 600)).toBe(true);
  });

  it('exports the whole chart as one self-contained SVG document: title, texts, labels, axis and bars', () => {
    const rows = build([item('A & <B>', 0), item('C', 1)]);
    const chart = exportSvg({
      rows, markers: new Map(), links: [{ from: 'A & <B>', to: 'C', critical: false }], stageColor: () => '#123456', colors: DEFAULT_COLORS, origin: 990, zoom: 4, rowHeight: 24, today: 1010,
      floats: false, floatText: String, scale: 'week', first: 990, last: 1040, title: 'Gantt', info: 'Scope: P1', legend: 'Red overdue', stageLegend: [{ name: 'Design', color: '#123456' }],
      notes: ['Baseline: v1'], labelOf: (row) => row.label, labelWidth: 200,
    });
    expect(chart.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(chart.svg.endsWith('</svg>')).toBe(true);
    expect(chart.width).toBe(200 + 51 * 4);
    expect(chart.svg).toContain('A &amp; &lt;B&gt;');
    for (const text of ['Scope: P1', 'Red overdue', 'Baseline: v1', 'Design', '<path ']) expect(chart.svg).toContain(text);
    // Nothing is fetched: no link to anything outside the document.
    expect(chart.svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|href=/);
  });
});

describe('the chart on a dark screen', () => {
  const light = (color: string): number => { const { r, g, b } = hexToRgb(color)!; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  it('F-PLN-23 C-PLN-38 rows, separators and header go down to the background, what is written on it goes up; states, stages and exports keep the colours of the pack', () => {
    const dark = onDarkScreen(DEFAULT_COLORS);
    for (const key of ['rootRow', 'lineRow', 'separator', 'header'] as const) expect(light(dark[key]), key).toBeLessThan(0.3);
    for (const key of ['darkText', 'baseline', 'link', 'today', 'critical'] as const) expect(light(dark[key]), key).toBeGreaterThan(0.4);
    expect(dark.states).toEqual(DEFAULT_COLORS.states);
    expect(DEFAULT_COLORS.rootRow).toBe('#e2e8f0');
  });
});

describe('5,000 bars', () => {
  it('builds the rows of 5,000 items fast, and the shapes of a window in a few milliseconds whatever the size of the chart', () => {
    const items: ItemSource[] = [];
    for (let index = 0; index < 5000; index++) {
      items.push(item(`I${index}`, index, {
        projectId: `P${index % 20}`, lineKey: `T:${index % 250}`, lineLabel: `PN-${index % 250}`, start: 40000 + (index * 7) % 3000, end: 40020 + (index * 7) % 3000,
        critical: index % 9 === 0, baseline: index % 3 === 0 ? { start: 40005 + (index * 7) % 3000, end: 40030 + (index * 7) % 3000 } : null,
      }));
    }
    const links = items.slice(1).map((entry, index) => ({ from: items[index]!.id, to: entry.id, critical: false }));
    const started = performance.now();
    const rows = build(items);
    const built = performance.now() - started;
    expect(rows.filter((row) => row.level === 'item')).toHaveLength(5000);
    // 20 projects, 500 lines.
    expect(rows.length).toBe(5000 + 500 + 20);
    const input = { origin: 39900, zoom: 8, rowHeight: 34, today: 41000, width: 1400, height: 800, links };
    const windowStarted = performance.now();
    let shapes = 0;
    const frames = 30;
    for (let frame = 0; frame < frames; frame++) shapes = scene(rows, { ...input, top: frame * 2000, left: frame * 400 }).length;
    const perFrame = (performance.now() - windowStarted) / frames;
    // A window of 24 rows never holds more than a few hundred shapes, out of 5,520 rows and 4,999 links.
    expect(shapes).toBeLessThan(600);
    // Generous ceilings (a loaded machine): one frame is 16 ms.
    expect(built).toBeLessThan(400);
    expect(perFrame).toBeLessThan(16);
    console.info(`gantt performance: rows of 5000 items in ${built.toFixed(1)} ms; window of ${shapes} shapes in ${perFrame.toFixed(2)} ms per frame`);
  });
});
