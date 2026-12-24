// The pointer on the header of the grid: dragging the edge of a column
// resizes it (a double click fits it to its content), dragging a title moves
// the column. The view state is changed once, when the drag ends.
import { MIN_COLUMN_WIDTH } from './layout';
import { clampWidth } from './view-state';

const DRAG_THRESHOLD = 5;
const CELL_PADDING = 22;
const HEADER_EXTRA = 34;
/** Rows measured by an auto-fit: enough to be right, few enough to be instant. */
export const AUTO_FIT_ROWS = 2000;

export interface ResizeHandlers {
  preview(width: number): void;
  commit(width: number): void;
}

export function startResize(event: PointerEvent, startWidth: number, handlers: ResizeHandlers): void {
  const startX = event.clientX;
  let width = startWidth;
  const move = (moveEvent: PointerEvent): void => {
    width = Math.max(MIN_COLUMN_WIDTH, startWidth + moveEvent.clientX - startX);
    handlers.preview(width);
  };
  const stop = (): void => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    handlers.commit(width);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  event.preventDefault();
  event.stopPropagation();
}

export interface DropTarget {
  columnId: string;
  side: 'before' | 'after';
  /** Where the insertion mark is drawn, in page coordinates. */
  x: number;
  top: number;
  height: number;
}

/** The column header under a point and the half of it the point is in. */
export function dropTargetAt(root: HTMLElement, x: number, y: number): DropTarget | null {
  const head = root.querySelector('thead');
  if (!head) return null;
  const box = head.getBoundingClientRect();
  const probeY = Math.max(box.top + 2, Math.min(y, box.bottom - 2));
  const cell = (document.elementFromPoint(x, probeY) as HTMLElement | null)?.closest<HTMLElement>('th[data-column]');
  if (!cell || !root.contains(cell)) return null;
  const rect = cell.getBoundingClientRect();
  const side = x < rect.left + rect.width / 2 ? 'before' : 'after';
  return { columnId: cell.dataset.column!, side, x: side === 'before' ? rect.left : rect.right, top: rect.top, height: rect.height };
}

export interface ReorderHandlers {
  /** The drag started (the pointer moved far enough) or moved on: where the column would go. */
  over(target: DropTarget | null, pointer: { x: number; y: number }): void;
  drop(target: DropTarget | null): void;
  /** The pointer was released without a drag: a plain click on the title. */
  click(): void;
}

export function startReorder(event: PointerEvent, root: HTMLElement, handlers: ReorderHandlers): void {
  if (event.button !== 0) return;
  const start = { x: event.clientX, y: event.clientY };
  let dragging = false;
  let target: DropTarget | null = null;
  const move = (moveEvent: PointerEvent): void => {
    if (!dragging && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < DRAG_THRESHOLD) return;
    dragging = true;
    target = dropTargetAt(root, moveEvent.clientX, moveEvent.clientY);
    handlers.over(target, { x: moveEvent.clientX, y: moveEvent.clientY });
  };
  const stop = (): void => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    if (dragging) handlers.drop(target);
    else handlers.click();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
}

/**
 * What the drawn cells of a column need beyond their text — the pill around a
 * list value, the indent of a tree, a swatch: the widest difference between a
 * cell laid out freely and its bare text. 0 when no cell of the column is drawn.
 */
function renderedExtra(root: HTMLElement, columnId: string, textWidth: (text: string) => number): number {
  const cells = root.querySelectorAll<HTMLElement>(`tbody td[data-column="${CSS.escape(columnId)}"]`);
  if (cells.length === 0) return 0;
  const probe = document.createElement('div');
  probe.className = 'grid__measure';
  root.appendChild(probe);
  let extra = 0;
  for (const cell of Array.from(cells)) {
    if (cell.querySelector('[data-grid-editor]')) continue;
    probe.replaceChildren(...Array.from(cell.childNodes, (child) => child.cloneNode(true)));
    extra = Math.max(extra, probe.getBoundingClientRect().width - textWidth(cell.textContent ?? ''));
  }
  probe.remove();
  return Math.ceil(extra);
}

/**
 * The width that shows the widest of these texts and the title, measured with the font of the grid;
 * `columnId` adds what the renderer of that column draws around the text.
 */
export function fitWidth(root: HTMLElement, title: string, texts: Iterable<string>, columnId?: string): number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return clampWidth(160);
  const style = getComputedStyle(root);
  const cellFont = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.font = cellFont;
  let widest = 0;
  for (const text of texts) {
    if (text.length === 0) continue;
    const width = context.measureText(text).width;
    if (width > widest) widest = width;
  }
  const extra = columnId === undefined ? 0 : renderedExtra(root, columnId, (text) => context.measureText(text).width);
  context.font = `600 12px ${style.fontFamily}`;
  return clampWidth(Math.max(widest + extra + CELL_PADDING, context.measureText(title).width + HEADER_EXTRA));
}
