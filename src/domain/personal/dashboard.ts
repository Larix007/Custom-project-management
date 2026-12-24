// The layout of a dashboard: widgets placed in reading order on a grid of
// twelve columns, each as wide and as tall as the user made it (architecture
// § 8 bis D). Pure: the screen draws it, the preferences store it.

export const DASHBOARD_COLUMNS = 12;
export const WIDGET_MIN_COLUMNS = 2;
export const WIDGET_MAX_ROWS = 6;
export const LAYOUT_VERSION = 1;

export interface WidgetPlacement {
  /** Unique in the layout. */
  id: string;
  /** Key of the widget in the registry. */
  type: string;
  columns: number;
  rows: number;
  /** What the widget itself keeps (the text of a note, the view it points to). */
  options?: Record<string, unknown>;
}

export interface DashboardLayout {
  version: number;
  widgets: WidgetPlacement[];
}

export interface WidgetSize {
  columns: number;
  rows: number;
}

export const DEFAULT_WIDGET_SIZE: WidgetSize = { columns: 4, rows: 2 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(value)));
const sized = (size: Partial<WidgetSize>): WidgetSize => ({
  columns: clamp(Number.isFinite(size.columns) ? size.columns! : DEFAULT_WIDGET_SIZE.columns, WIDGET_MIN_COLUMNS, DASHBOARD_COLUMNS),
  rows: clamp(Number.isFinite(size.rows) ? size.rows! : DEFAULT_WIDGET_SIZE.rows, 1, WIDGET_MAX_ROWS),
});

/**
 * A stored layout read back: widgets of a type that no longer exists are left
 * out and reported, sizes are brought within the grid, ids are made unique.
 * Null when nothing readable is stored: the delivered layout applies.
 */
export function readLayout(raw: unknown, knownTypes: ReadonlySet<string>): { layout: DashboardLayout; dropped: string[] } | null {
  const list = (raw as { widgets?: unknown } | null | undefined)?.widgets;
  if (typeof raw !== 'object' || raw === null || !Array.isArray(list)) return null;
  const dropped: string[] = [];
  const ids = new Set<string>();
  const widgets: WidgetPlacement[] = [];
  for (const item of list as Partial<WidgetPlacement>[]) {
    if (typeof item !== 'object' || item === null || typeof item.type !== 'string') continue;
    if (!knownTypes.has(item.type)) {
      dropped.push(item.type);
      continue;
    }
    let id = typeof item.id === 'string' && item.id.length > 0 ? item.id : item.type;
    for (let n = 2; ids.has(id); n++) id = `${item.type}-${n}`;
    ids.add(id);
    const options = typeof item.options === 'object' && item.options !== null ? { options: { ...item.options } } : {};
    widgets.push({ id, type: item.type, ...sized(item), ...options });
  }
  return { layout: { version: LAYOUT_VERSION, widgets }, dropped };
}

/** Adds a widget at the end, under an id no other widget has. */
export function addWidget(layout: DashboardLayout, type: string, size: Partial<WidgetSize> = {}, options?: Record<string, unknown>): DashboardLayout {
  const ids = new Set(layout.widgets.map((widget) => widget.id));
  let id = type;
  for (let n = 2; ids.has(id); n++) id = `${type}-${n}`;
  return { version: LAYOUT_VERSION, widgets: [...layout.widgets, { id, type, ...sized(size), ...(options ? { options } : {}) }] };
}

export function removeWidget(layout: DashboardLayout, id: string): DashboardLayout {
  return { version: LAYOUT_VERSION, widgets: layout.widgets.filter((widget) => widget.id !== id) };
}

/** Moves a widget earlier (-1) or later (+1) in reading order; unchanged at an end. */
export function moveWidget(layout: DashboardLayout, id: string, delta: number): DashboardLayout {
  const from = layout.widgets.findIndex((widget) => widget.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= layout.widgets.length) return layout;
  const widgets = layout.widgets.slice();
  const [moved] = widgets.splice(from, 1);
  widgets.splice(to, 0, moved!);
  return { version: LAYOUT_VERSION, widgets };
}

/**
 * Puts a widget just before or just after another one in reading order (drag
 * and drop); unchanged when either is unknown, when they are the same, or
 * when it is there already.
 */
export function placeWidget(layout: DashboardLayout, id: string, targetId: string, side: 'before' | 'after'): DashboardLayout {
  const from = layout.widgets.findIndex((widget) => widget.id === id);
  if (from < 0 || id === targetId || !layout.widgets.some((widget) => widget.id === targetId)) return layout;
  const widgets = layout.widgets.slice();
  const [moved] = widgets.splice(from, 1);
  const at = widgets.findIndex((widget) => widget.id === targetId) + (side === 'after' ? 1 : 0);
  if (at === from) return layout;
  widgets.splice(at, 0, moved!);
  return { version: LAYOUT_VERSION, widgets };
}

/** The side of a widget a pointer is on: its first half before, its second half after. */
export function dropSide(pointer: number, start: number, size: number): 'before' | 'after' {
  return pointer < start + size / 2 ? 'before' : 'after';
}

/** Changes the size of a widget by steps, within the grid. */
export function resizeWidget(layout: DashboardLayout, id: string, change: Partial<WidgetSize>): DashboardLayout {
  return {
    version: LAYOUT_VERSION,
    widgets: layout.widgets.map((widget) => (widget.id !== id ? widget : {
      ...widget, ...sized({ columns: widget.columns + (change.columns ?? 0), rows: widget.rows + (change.rows ?? 0) }),
    })),
  };
}

export function setWidgetOptions(layout: DashboardLayout, id: string, options: Record<string, unknown>): DashboardLayout {
  return {
    version: LAYOUT_VERSION,
    widgets: layout.widgets.map((widget) => (widget.id !== id ? widget : { ...widget, options: { ...widget.options, ...options } })),
  };
}

/** Where a widget may still go: what its controls offer. */
export function widgetMoves(layout: DashboardLayout, id: string): { earlier: boolean; later: boolean; wider: boolean; narrower: boolean; taller: boolean; shorter: boolean } {
  const at = layout.widgets.findIndex((widget) => widget.id === id);
  const widget = layout.widgets[at];
  if (!widget) return { earlier: false, later: false, wider: false, narrower: false, taller: false, shorter: false };
  return {
    earlier: at > 0, later: at < layout.widgets.length - 1,
    wider: widget.columns < DASHBOARD_COLUMNS, narrower: widget.columns > WIDGET_MIN_COLUMNS,
    taller: widget.rows < WIDGET_MAX_ROWS, shorter: widget.rows > 1,
  };
}
