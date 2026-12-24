// The rules of the stack of floating layers, apart from the DOM so that they
// are tested alone: which layer Escape closes, when a control keeps Escape
// for itself, and how the dialogs pile up (the last one opened is in front
// and is the one that can be clicked).

export interface LayerEntry {
  close(): void;
  /** A dialog: it takes the whole screen, nothing under it answers. */
  modal: boolean;
  /**
   * A dialog that waits for an answer (question, message, report): it stands in front of the ordinary dialogs
   * whatever the order they were drawn in — the dialog it was asked from may be drawn again under it.
   */
  front: boolean;
  /** Rank among the dialogs of its kind open when it was opened: 0 for the first. */
  depth: number;
}

/**
 * z-index of the scrim of a dialog: under the popovers (120) it opens itself, above the dialog it was opened from.
 * The dialogs that wait for an answer have the last ranks, above every ordinary dialog.
 */
export const SCRIM_BASE = 110;
export const SCRIM_FRONT = 117;
export const SCRIM_TOP = 119;

export function scrimZIndex(depth: number, front = false): number {
  const rank = Math.max(0, depth);
  return front ? Math.min(SCRIM_FRONT + rank, SCRIM_TOP) : Math.min(SCRIM_BASE + rank, SCRIM_FRONT - 1);
}

/** One number to compare two dialogs: the greater is in front. */
export function layerRank(entry: Pick<LayerEntry, 'front' | 'depth'>): number {
  return (entry.front ? 1000 : 0) + entry.depth;
}

export interface LayerStack {
  push(close: () => void, options?: { modal?: boolean; front?: boolean }): LayerEntry;
  remove(entry: LayerEntry): void;
  top(): LayerEntry | undefined;
  size(): number;
  /** Number of dialogs open. */
  modals(): number;
  /** True for the dialog in front of every other one. */
  isFront(entry: LayerEntry): boolean;
}

export function createLayerStack(): LayerStack {
  const stack: LayerEntry[] = [];
  return {
    push(close, options = {}) {
      const modal = options.modal === true;
      const front = modal && options.front === true;
      // A dialog opened over another one stands in front of every dialog of its kind open, whatever was closed in between.
      const depth = modal ? stack.reduce((max, entry) => (entry.modal && entry.front === front ? Math.max(max, entry.depth + 1) : max), 0) : 0;
      const entry: LayerEntry = { close, modal, front, depth };
      // An ordinary dialog drawn while a question waits goes under it: Escape and the clicks stay with the question.
      const waiting = modal && !front ? stack.findIndex((other) => other.front) : -1;
      if (waiting >= 0) stack.splice(waiting, 0, entry);
      else stack.push(entry);
      return entry;
    },
    remove(entry) {
      const index = stack.indexOf(entry);
      if (index >= 0) stack.splice(index, 1);
    },
    top: () => stack[stack.length - 1],
    size: () => stack.length,
    modals: () => stack.filter((entry) => entry.modal).length,
    isFront: (entry) => entry.modal && stack.includes(entry) && stack.every((other) => !other.modal || layerRank(other) <= layerRank(entry)),
  };
}

/**
 * Whether Escape closes the top layer. A control that gives Escape a meaning
 * of its own (a cell being edited, a filter being typed) keeps it — unless a
 * dialog is open and the control is behind it: the focus was left outside the
 * dialog, and Escape must still close the dialog (R-APP-68).
 */
export function escapeCloses(input: { topModal: boolean; targetInTop: boolean; targetLocal: boolean }): boolean {
  if (!input.targetLocal) return true;
  return input.topModal && !input.targetInTop;
}

/**
 * Where the focus goes when it leaves an open dialog: back inside, unless it
 * went to a floating layer the dialog opened itself (the list of a select).
 */
export function focusReturns(input: { isTopModal: boolean; targetInDialog: boolean; targetInFloatingLayer: boolean }): boolean {
  return input.isTopModal && !input.targetInDialog && !input.targetInFloatingLayer;
}
