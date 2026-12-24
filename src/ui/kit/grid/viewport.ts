// What the grid needs from the page: the size and scroll position of its
// viewport (virtualisation), the widths the user gave to columns, and the
// cell under the pointer.
import type { RefObject } from 'preact';
import { useLayoutEffect, useState, type Dispatch, type StateUpdater } from 'preact/hooks';
import { columnWidth, MIN_COLUMN_WIDTH } from './layout';
import type { Cell } from './selection';
import type { GridColumn } from './types';

export interface Viewport {
  top: number;
  height: number;
}

/** The scroll position and height of the scrolling element, kept up to date when it is resized. */
export function useViewport(container: RefObject<HTMLElement | null>): [Viewport, Dispatch<StateUpdater<Viewport>>] {
  const [scroll, setScroll] = useState<Viewport>({ top: 0, height: 480 });
  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    const measure = (): void => setScroll((current) => (current.height === element.clientHeight ? current : { ...current, height: element.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [scroll, setScroll];
}

/** The width of every column, and the drag of a header edge that changes one. */
export function useColumnWidths<R>(columns: readonly GridColumn<R>[]): {
  colWidths: number[];
  onResizeStart(columnId: string, event: PointerEvent): void;
} {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const colWidths = columns.map((column) => columnWidth(column, widths[column.id]));
  const onResizeStart = (columnId: string, event: PointerEvent): void => {
    const index = columns.findIndex((column) => column.id === columnId);
    const startWidth = colWidths[index] ?? MIN_COLUMN_WIDTH;
    const startX = event.clientX;
    const move = (moveEvent: PointerEvent): void => {
      setWidths((current) => ({ ...current, [columnId]: Math.max(MIN_COLUMN_WIDTH, startWidth + moveEvent.clientX - startX) }));
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    event.preventDefault();
  };
  return { colWidths, onResizeStart };
}

/** The cell an event happened in; column -1 is the gutter of its row. */
export function cellOf(target: EventTarget | null): Cell | null {
  const td = (target as HTMLElement | null)?.closest<HTMLElement>('td[data-r]');
  if (!td) return null;
  return { row: Number(td.dataset.r), col: td.dataset.c === undefined ? -1 : Number(td.dataset.c) };
}

/** Scrolls sideways so that a column is seen, beside the frozen columns and the row actions. */
export function revealColumn(element: HTMLElement, left: number, width: number, frozenWidth: number, actionsWidth: number): void {
  const right = left + width;
  const viewRight = element.scrollLeft + element.clientWidth - actionsWidth;
  if (left < element.scrollLeft + frozenWidth) element.scrollLeft = left - frozenWidth;
  else if (right > viewRight) element.scrollLeft += right - viewRight;
}
