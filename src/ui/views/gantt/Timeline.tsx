// The drawing of a Gantt chart: an SVG of the window only (rows and days are
// virtualised: what is not seen is neither computed nor in the page), scrolled
// horizontally by itself and vertically with the table beside it. The pointer
// reads a bar (tooltip), opens it (click), moves or resizes it (drag), links
// two bars (drag from the handle); the keyboard does the same on the active
// row. Nothing is written here: each gesture is handed to the view.
import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DragKind } from '../../../application/gantt/edits';
import type { GanttModel } from '../../../application/gantt/model';
import { clampZoom, type Scale } from '../../../domain/gantt/axis';
import type { GanttColors } from '../../../domain/gantt/options';
import type { GanttRow } from '../../../domain/gantt/rows';
import { axisScene, barBox, bodyScene, type Shape } from '../../../domain/gantt/scene';
import { fromSerial } from '../../../domain/util/dates';

export interface TimelineApi { scrollToDay(day: number, fraction?: number): void; width(): number }

export interface TimelineProps {
  rows: readonly (GanttRow | null)[];
  model: GanttModel;
  /** The colours of the pack, as they read on the theme in use. */
  colors: GanttColors;
  zoom: number;
  scale: Scale;
  /** First and last day of the axis. */
  origin: number;
  last: number;
  rowHeight: number;
  headerHeight: number;
  /** Vertical scroll of the table the rows are aligned with. */
  top: number;
  floats: boolean;
  links: boolean;
  months: readonly string[];
  /** 1 = Monday … 7 = Sunday: the first day of the week of the user. */
  firstWeekday?: number;
  label: string;
  help: string;
  canMove(row: GanttRow): boolean;
  canLink: boolean;
  tooltip(row: GanttRow, shape: { part?: string; mark?: string }): string[];
  floatText(days: number): string;
  onScrollBy(pixels: number): void;
  onZoom(zoom: number): void;
  onOpen(row: GanttRow): void;
  onMenu(row: GanttRow | null, at: { x: number; y: number }): void;
  onDrag(row: GanttRow, kind: DragKind, days: number): void;
  onLink(from: GanttRow, to: GanttRow): void;
  onApi(api: TimelineApi | null): void;
}

type Press =
  | { kind: DragKind; row: GanttRow; x: number; moved: boolean }
  | { kind: 'link'; row: GanttRow; x: number; moved: boolean }
  | { kind: 'pan'; x: number; left: number; moved: boolean; open: GanttRow | null };

const BAND = 20;

function draw(shape: Shape, key: number): JSX.Element {
  switch (shape.kind) {
    case 'rect':
      return <rect key={key} x={shape.x} y={shape.y} width={Math.max(0, shape.w)} height={shape.h} fill={shape.fill} rx={shape.rx} stroke={shape.stroke} stroke-width={shape.strokeWidth} opacity={shape.opacity} data-row={shape.row} data-part={shape.part} />;
    case 'poly':
      return <polygon key={key} points={shape.points.map(([x, y]) => `${x},${y}`).join(' ')} fill={shape.fill} stroke={shape.stroke} stroke-width={shape.strokeWidth} data-row={shape.row} data-part={shape.part} data-mark={shape.mark} />;
    case 'line':
      return <line key={key} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.stroke} stroke-width={shape.width} stroke-dasharray={shape.dash} data-part={shape.part} />;
    case 'path':
      return <path key={key} d={shape.d} fill="none" stroke={shape.stroke} stroke-width={shape.width} data-link={shape.link} />;
    default:
      return <text key={key} x={shape.x} y={shape.y} fill={shape.fill} font-size={shape.size} text-anchor={shape.anchor} font-weight={shape.bold ? 700 : undefined}>{shape.text}</text>;
  }
}

export function Timeline(props: TimelineProps): JSX.Element {
  const { rows, model, colors, zoom, origin, rowHeight, headerHeight } = props;
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 800, height: 400 });
  const [hover, setHover] = useState<{ row: string; part?: string; mark?: string } | null>(null);
  const [drag, setDrag] = useState<{ row: GanttRow; kind: DragKind; days: number } | null>(null);
  const [linking, setLinking] = useState<{ row: GanttRow; x: number; y: number } | null>(null);
  const [active, setActive] = useState(-1);
  const press = useRef<Press | null>(null);
  const anchor = useRef<{ day: number; x: number } | null>(null);
  const geometry = useRef({ zoom, origin, left: 0, width: 800 });
  const latest = useRef(props);
  latest.current = props;
  const bodyHeight = Math.max(0, view.height - headerHeight);
  const total = Math.max(view.width, Math.ceil((props.last - origin + 1) * zoom));

  const read = (): void => {
    const element = box.current;
    if (!element) return;
    setView((before) => (before.left === element.scrollLeft && before.width === element.clientWidth && before.height === element.clientHeight
      ? before : { left: element.scrollLeft, width: element.clientWidth, height: element.clientHeight }));
  };
  const scrollToDay = (day: number, fraction = 1 / 3): void => {
    const element = box.current;
    if (!element) return;
    element.scrollLeft = Math.max(0, (day - latest.current.origin) * latest.current.zoom - element.clientWidth * fraction);
    read();
  };

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    // R-PLN-46: the chart opens on today.
    scrollToDay(latest.current.model.today);
    props.onApi({ scrollToDay, width: () => box.current?.clientWidth ?? 800 });
    // Ctrl + wheel zooms around the pointer; the wheel alone scrolls the rows with the table.
    const wheel = (event: WheelEvent): void => {
      const now = latest.current;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const x = event.clientX - element.getBoundingClientRect().left;
        anchor.current = { day: (x + element.scrollLeft) / now.zoom + now.origin, x };
        now.onZoom(clampZoom(now.zoom * Math.exp(-event.deltaY * 0.0015)));
      } else if (!event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        now.onScrollBy(event.deltaY);
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener('wheel', wheel);
      props.onApi(null);
    };
  }, []);

  // A change of zoom keeps the day under the pointer (or the middle of the window) where it was.
  useLayoutEffect(() => {
    const element = box.current;
    const before = geometry.current;
    if (element && (before.zoom !== zoom || before.origin !== origin)) {
      const at = anchor.current ?? { day: (before.left + before.width / 2) / before.zoom + before.origin, x: before.width / 2 };
      element.scrollLeft = Math.max(0, (at.day - origin) * zoom - at.x);
      anchor.current = null;
      read();
    }
    geometry.current = { zoom, origin, left: element?.scrollLeft ?? 0, width: element?.clientWidth ?? 800 };
  });

  const window = { origin, zoom, rowHeight, left: view.left, top: props.top };
  const axis = useMemo(
    () => axisScene({ scale: props.scale, origin, zoom, left: view.left, width: view.width, bandHeight: BAND, headerHeight, colors, months: props.months, today: model.today, firstWeekday: props.firstWeekday }),
    [props.scale, origin, zoom, view.left, view.width, headerHeight, colors, model, props.firstWeekday],
  );
  const stageColor = (rank: number): string => model.stages.find((stage) => stage.rank === rank)?.color ?? colors.noStage;
  const shapes = useMemo(() => bodyScene({
    rows, markers: model.markers, links: props.links ? model.links : [], stageColor, colors, ...window, today: model.today,
    width: view.width, height: bodyHeight, floats: props.floats, floatText: props.floatText, hover: hover?.row, movable: props.canMove,
  }), [rows, model, colors, zoom, origin, rowHeight, view, props.top, props.floats, props.links, hover?.row, bodyHeight]);

  const rowAt = (clientY: number): { row: GanttRow | null; index: number } => {
    const svg = box.current?.querySelector('.gantt__body');
    const y = clientY - (svg?.getBoundingClientRect().top ?? 0) + props.top;
    const index = Math.floor(y / rowHeight);
    return { row: rows[index] ?? null, index };
  };
  const targetOf = (event: PointerEvent | MouseEvent): { row: GanttRow | null; part?: string; mark?: string } => {
    const element = (event.target as Element).closest?.('[data-row]');
    const id = element?.getAttribute('data-row');
    const row = id ? rows.find((candidate) => candidate?.id === id) ?? null : null;
    return { row, part: element?.getAttribute('data-part') ?? undefined, mark: element?.getAttribute('data-mark') ?? undefined };
  };
  const showTip = (event: PointerEvent, lines: string[] | null): void => {
    const element = tip.current;
    const host = box.current;
    if (!element || !host) return;
    if (!lines || lines.length === 0) { element.hidden = true; return; }
    const bounds = host.getBoundingClientRect();
    element.hidden = false;
    element.textContent = '';
    for (const line of lines) {
      const part = document.createElement('div');
      part.textContent = line;
      element.append(part);
    }
    element.style.left = `${Math.min(bounds.width - 240, Math.max(4, event.clientX - bounds.left + 14))}px`;
    element.style.top = `${Math.max(4, event.clientY - bounds.top + 16)}px`;
  };

  const down = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    const hit = targetOf(event);
    const movable = hit.row !== null && hit.row.level === 'item' && props.canMove(hit.row);
    if (hit.row && hit.part === 'link' && props.canLink) press.current = { kind: 'link', row: hit.row, x: event.clientX, moved: false };
    else if (hit.row && movable && (hit.part === 'bar' || hit.part === 'start' || hit.part === 'end')) {
      press.current = { kind: hit.part === 'bar' ? 'move' : hit.part, row: hit.row, x: event.clientX, moved: false };
    } else press.current = { kind: 'pan', x: event.clientX, left: box.current?.scrollLeft ?? 0, moved: false, open: hit.part === 'bar' || hit.part === 'marker' ? hit.row : null };
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    box.current?.focus({ preventScroll: true });
  };
  const move = (event: PointerEvent): void => {
    const pressed = press.current;
    if (!pressed) {
      const hit = targetOf(event);
      const next = hit.row && hit.part !== 'row' ? { row: hit.row.id, part: hit.part, mark: hit.mark } : null;
      if ((next?.row ?? '') !== (hover?.row ?? '') || next?.mark !== hover?.mark) setHover(next);
      showTip(event, hit.row && hit.part !== 'row' ? props.tooltip(hit.row, hit) : null);
      return;
    }
    const dx = event.clientX - pressed.x;
    if (Math.abs(dx) > 3) pressed.moved = true;
    if (!pressed.moved) return;
    if (pressed.kind === 'pan') { if (box.current) box.current.scrollLeft = pressed.left - dx; return; }
    if (pressed.kind === 'link') {
      const bounds = box.current!.querySelector('.gantt__body')!.getBoundingClientRect();
      setLinking({ row: pressed.row, x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      return;
    }
    const days = Math.round(dx / zoom);
    setDrag({ row: pressed.row, kind: pressed.kind, days });
    const end = pressed.row.end + (pressed.kind === 'start' ? 0 : days);
    const start = pressed.row.start + (pressed.kind === 'end' ? 0 : days);
    showTip(event, [`${fromSerial(Math.min(start, end)) ?? ''} \u2192 ${fromSerial(end) ?? ''}`]);
  };
  const up = (event: PointerEvent): void => {
    const pressed = press.current;
    press.current = null;
    setDrag(null);
    setLinking(null);
    if (tip.current) tip.current.hidden = true;
    if (!pressed) return;
    if (!pressed.moved) {
      const row = pressed.kind === 'pan' ? pressed.open : pressed.row;
      const at = rowAt(event.clientY);
      if (at.row) setActive(at.index);
      if (row && pressed.kind !== 'link') props.onOpen(row);
      return;
    }
    if (pressed.kind === 'pan') return;
    if (pressed.kind === 'link') {
      const to = rowAt(event.clientY).row;
      if (to && to.level === 'item' && to.id !== pressed.row.id) props.onLink(pressed.row, to);
      return;
    }
    const days = Math.round((event.clientX - pressed.x) / zoom);
    if (days !== 0) props.onDrag(pressed.row, pressed.kind, days);
  };

  const key = (event: KeyboardEvent): void => {
    const element = box.current;
    if (!element) return;
    const step = Math.max(40, view.width / 6);
    const row = rows[active] ?? null;
    const go = (index: number): void => {
      const next = Math.max(0, Math.min(rows.length - 1, index));
      setActive(next);
      if (next * rowHeight < props.top) props.onScrollBy(next * rowHeight - props.top);
      else if ((next + 1) * rowHeight > props.top + bodyHeight) props.onScrollBy((next + 1) * rowHeight - props.top - bodyHeight);
    };
    if (event.key === 'Escape' && press.current) { press.current = null; setDrag(null); setLinking(null); }
    else if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      // The keyboard moves the bar of the active row by a day (Shift: its end only).
      if (row && row.level === 'item' && props.canMove(row)) props.onDrag(row, event.shiftKey ? 'end' : 'move', event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'ArrowLeft') element.scrollLeft -= step;
    else if (event.key === 'ArrowRight') element.scrollLeft += step;
    else if (event.key === 'ArrowDown') go(active + 1);
    else if (event.key === 'ArrowUp') go(active - 1);
    else if (event.key === 'Enter' && row) props.onOpen(row);
    else if (event.key === '+' || event.key === '=') props.onZoom(clampZoom(zoom * 1.25));
    else if (event.key === '-') props.onZoom(clampZoom(zoom / 1.25));
    else if (event.key === 'Home') scrollToDay(model.today);
    else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      const bounds = element.getBoundingClientRect();
      props.onMenu(row, { x: bounds.left + 40, y: bounds.top + headerHeight + Math.max(0, active * rowHeight - props.top) });
    } else return;
    event.preventDefault();
  };

  const ghost = drag ? barBox({ ...drag.row, start: drag.row.start + (drag.kind === 'end' ? 0 : drag.days), end: drag.row.end + (drag.kind === 'start' ? 0 : drag.days) }, rows.indexOf(drag.row), window) : null;
  const linkFrom = linking ? barBox(linking.row, rows.indexOf(linking.row), window) : null;
  const activeY = active >= 0 ? active * rowHeight - props.top : -1;
  return (
    <div
      ref={box} class="gantt__time" tabIndex={0} role="group" aria-label={props.label} aria-describedby="gantt-keys" data-testid="gantt-timeline"
      onScroll={read} onKeyDown={key} data-zoom={zoom.toFixed(3)} data-scale={props.scale}
    >
      <span id="gantt-keys" class="gantt__sr">{props.help}</span>
      <div class="gantt__time-size" style={{ width: `${total}px` }}>
        <div class="gantt__time-window" style={{ width: `${view.width}px` }}>
          <svg class="gantt__axis" width={view.width} height={headerHeight} aria-hidden="true">{axis.header.map(draw)}</svg>
          <svg
            class={`gantt__body${drag || linking ? ' gantt__body--dragging' : ''}`} width={view.width} height={bodyHeight} role="img" aria-label={props.label} data-testid="gantt-body"
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { if (!press.current) { setHover(null); if (tip.current) tip.current.hidden = true; } }}
            onDblClick={(event) => { const at = rowAt(event.clientY); if (at.row) props.onOpen(at.row); }}
            onContextMenu={(event) => { event.preventDefault(); const at = rowAt(event.clientY); if (at.row) setActive(at.index); props.onMenu(at.row, { x: event.clientX, y: event.clientY }); }}
          >
            {axis.grid.map((x, index) => <line key={`g${index}`} x1={x} y1={0} x2={x} y2={bodyHeight} stroke={colors.separator} stroke-width={0.5} />)}
            {activeY >= 0 && activeY < bodyHeight ? <rect class="gantt__active" x={0} y={activeY} width={view.width} height={rowHeight} /> : null}
            {shapes.map(draw)}
            {ghost ? <rect class="gantt__ghost" x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} rx={3} /> : null}
            {linking && linkFrom ? <line class="gantt__linking" x1={linkFrom.x + linkFrom.w} y1={linkFrom.y + linkFrom.h / 2} x2={linking.x} y2={linking.y} /> : null}
          </svg>
          <div ref={tip} class="gantt__tip" role="tooltip" hidden />
        </div>
      </div>
    </div>
  );
}
