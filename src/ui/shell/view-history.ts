// VIEW-STATE-GESTURES-NOT-IN-HISTORY (architecture § 8 bis A, "every gesture is undoable"): what the user arranges
// in a table - a sort, a filter, a column hidden, moved, resized or frozen, a grouping, a saved view applied - is
// undone by Ctrl+Z and redone by Ctrl+Y like a change of the data, in the order the gestures were made.
//
// The arrangement of a table is not data of the workspace: it never enters the history of the store. It is kept
// here, per screen shown, and placed among the gestures of the data by an anchor: the gesture of the data that was
// the last one when the arrangement was changed. Ctrl+Z undoes an arrangement only while that gesture is still the
// last one - so an edit made after a sort is undone before the sort, and a sort made after an edit before the edit.
// The rules are pure; the holder at the end keeps one history per application opened.
import type { GridViewState } from '../kit/grid';

export type ViewChangeKind = 'sort' | 'filter' | 'group' | 'freeze' | 'columns' | 'view' | 'display';

/** What a screen shows: the saved view applied and the arrangement of its table. */
export interface ViewShown { viewId: string; state: GridViewState }

export interface ViewStep {
  /** The screen arranged (the key its saved views are stored under). */
  target: string;
  before: ViewShown;
  after: ViewShown;
  kind: ViewChangeKind;
  /** Id of the gesture of the data that was the last one when the step was made; '' when there was none. */
  anchor: string;
  /** When it was made, in milliseconds: two steps of the same kind made in a row within a moment are one gesture. */
  at: number;
}

export interface ViewHistory { undo: ViewStep[]; redo: ViewStep[] }

export const EMPTY_VIEW_HISTORY: ViewHistory = { undo: [], redo: [] };
/** Steps of the same kind closer than this are one gesture (a filter typed letter by letter). */
export const VIEW_MERGE_MS = 1200;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What kind of arrangement turns `before` into `after`; null when nothing the user sees changed. */
export function viewChangeKind(before: ViewShown, after: ViewShown): ViewChangeKind | null {
  const a = before.state;
  const b = after.state;
  if (before.viewId !== after.viewId) return same(a, b) ? null : 'view';
  if (!same(a.sort, b.sort)) return 'sort';
  if (!same(a.filters, b.filters)) return 'filter';
  if (!same(a.groupBy, b.groupBy) || !same(a.collapsed, b.collapsed) || !same(a.subtotals, b.subtotals)) return 'group';
  // A column dropped among the frozen ones takes their pin: what the user made is a move, named as one.
  const ids = (state: GridViewState, other: GridViewState): string[] => state.columns.map((column) => column.id).filter((id) => other.columns.some((column) => column.id === id));
  if (!same(ids(a, b), ids(b, a))) return 'columns';
  const pins = (state: GridViewState): unknown => state.columns.filter((column) => column.pin !== undefined).map((column) => [column.id, column.pin]);
  if (a.frozenRows !== b.frozenRows || !same(pins(a), pins(b))) return 'freeze';
  if (!same(a.columns, b.columns)) return 'columns';
  return same(a, b) ? null : 'display';
}

/** The history with one more step; a step of the same kind made just after another on the same screen extends it. */
export function recorded(history: ViewHistory, step: ViewStep, mergeMs: number = VIEW_MERGE_MS): ViewHistory {
  const last = history.undo[history.undo.length - 1];
  const merges = last !== undefined && last.target === step.target && last.kind === step.kind && last.anchor === step.anchor
    && last.kind !== 'view' && step.at - last.at <= mergeMs;
  if (!merges) return { undo: [...history.undo, step], redo: [] };
  const merged: ViewStep = { ...last, after: step.after, at: step.at };
  const rest = history.undo.slice(0, -1);
  // Typed back to where it started: nothing is left to undo.
  return { undo: viewChangeKind(merged.before, merged.after) === null ? rest : [...rest, merged], redo: [] };
}

/**
 * The history without the steps that can no longer be reached: those of the top whose anchor left the gestures of
 * the data (undone from the panel, compacted), and those to redo once a new gesture of the data closed that way.
 */
export function settled(history: ViewHistory, dataIds: readonly string[], dataCanRedo: boolean): ViewHistory {
  const known = new Set(['', ...dataIds]);
  const top = dataIds[dataIds.length - 1] ?? '';
  let undo = history.undo;
  while (undo.length > 0 && !known.has(undo[undo.length - 1]!.anchor)) undo = undo.slice(0, -1);
  const redo = dataCanRedo ? history.redo : history.redo.filter((step) => step.anchor === top);
  return undo === history.undo && redo.length === history.redo.length ? history : { undo, redo };
}

/** The arrangement Ctrl+Z undoes now: the last one, while no gesture of the data was made after it. */
export function undoableStep(history: ViewHistory, dataTop: string): ViewStep | undefined {
  const step = history.undo[history.undo.length - 1];
  return step && step.anchor === dataTop ? step : undefined;
}

/** The arrangement Ctrl+Y redoes now: the last one undone, once the data is back where it was made. */
export function redoableStep(history: ViewHistory, dataTop: string): ViewStep | undefined {
  const step = history.redo[history.redo.length - 1];
  return step && step.anchor === dataTop ? step : undefined;
}

export const afterUndo = (history: ViewHistory): ViewHistory =>
  (history.undo.length === 0 ? history : { undo: history.undo.slice(0, -1), redo: [...history.redo, history.undo[history.undo.length - 1]!] });

export const afterRedo = (history: ViewHistory): ViewHistory =>
  (history.redo.length === 0 ? history : { undo: [...history.undo, history.redo[history.redo.length - 1]!], redo: history.redo.slice(0, -1) });

/** A screen that is no longer shown takes its steps away: Ctrl+Z never rearranges a table the user does not see. */
export const withoutTarget = (history: ViewHistory, target: string): ViewHistory =>
  ({ undo: history.undo.filter((step) => step.target !== target), redo: history.redo.filter((step) => step.target !== target) });

// ---------------------------------------------------------------- the holder, one per application opened

export interface ViewHistoryHolder {
  /** A screen shown says how to put an arrangement back; the function returned is called when it leaves. */
  attach(target: string, show: (shown: ViewShown) => void): () => void;
  /** An arrangement the user just made on a screen; `spelled`: the state replaced with every column written out, to name the gesture. */
  record(target: string, before: ViewShown, after: ViewShown, spelled?: GridViewState): void;
  /** Told each time what Ctrl+Z or Ctrl+Y would do may have changed: the buttons that say it are drawn again. */
  subscribe(fn: () => void): () => void;
  undoable(): ViewStep | undefined;
  redoable(): ViewStep | undefined;
  /** Puts back what the last arrangement replaced; false when there is none to undo now. */
  undo(): boolean;
  redo(): boolean;
}

interface DataStack { undoStack(): { id?: string }[]; redoStack(): unknown[]; subscribe?(fn: () => void): unknown }

export function createViewHistory(data: DataStack, now: () => number = () => Date.now()): ViewHistoryHolder {
  let history = EMPTY_VIEW_HISTORY;
  const shows = new Map<string, (shown: ViewShown) => void>();
  const ids = (): string[] => data.undoStack().map((entry) => entry.id ?? '');
  const top = (): string => { const all = ids(); return all[all.length - 1] ?? ''; };
  const settle = (): void => { history = settled(history, ids(), data.redoStack().length > 0); };
  // A new gesture of the data closes what could be redone: said at once, not at the next key.
  data.subscribe?.(() => { if (history.undo.length > 0 || history.redo.length > 0) settle(); });
  const listeners = new Set<() => void>();
  const changed = (): void => listeners.forEach((listener) => listener());
  const holder: ViewHistoryHolder = {
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    attach(target, show) {
      shows.set(target, show);
      return () => {
        if (shows.get(target) !== show) return;
        shows.delete(target);
        history = withoutTarget(history, target);
        changed();
      };
    },
    record(target, before, after, spelled) {
      if (viewChangeKind(before, after) === null) return;
      const kind = viewChangeKind(spelled ? { viewId: before.viewId, state: spelled } : before, after) ?? 'columns';
      settle();
      history = recorded(history, { target, before, after, kind, anchor: top(), at: now() });
      changed();
    },
    undoable() { settle(); return undoableStep(history, top()); },
    redoable() { settle(); return redoableStep(history, top()); },
    undo() {
      const step = holder.undoable();
      const show = step ? shows.get(step.target) : undefined;
      if (!step || !show) return false;
      history = afterUndo(history);
      show(step.before);
      changed();
      return true;
    },
    redo() {
      const step = holder.redoable();
      const show = step ? shows.get(step.target) : undefined;
      if (!step || !show) return false;
      history = afterRedo(history);
      show(step.after);
      changed();
      return true;
    },
  };
  return holder;
}

const HOLDERS = new WeakMap<object, ViewHistoryHolder>();

/** The history of the arrangements of the application opened on this workspace. */
export function viewHistoryOf(app: { ws: { store: DataStack } }): ViewHistoryHolder {
  let holder = HOLDERS.get(app);
  if (!holder) {
    holder = createViewHistory(app.ws.store);
    HOLDERS.set(app, holder);
  }
  return holder;
}
