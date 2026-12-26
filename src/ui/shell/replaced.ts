// A whole workspace put in the place of another (a restore point brought back,
// a file imported over it) is a gesture like any other: Ctrl+Z takes it back
// and Ctrl+Y makes it again (architecture § 8 bis A, "every gesture is
// undoable"). It cannot live in the history of the workspace - that history
// was replaced with it - so the device remembers it here: which restore point
// holds the other workspace, and where the history stood when it opened. The
// gestures made since are undone first: the step waits until the history is
// back at that place.
import type { DeviceMemory } from '../../application/ports/system';
import type { Store } from '../../application/ports/store';

export interface Replaced {
  /** 'undo': Ctrl+Z brings the other workspace back; 'redo': it was just taken back, Ctrl+Y makes it again. */
  direction: 'undo' | 'redo';
  kind: 'restore' | 'import';
  /** The restore point that holds the other workspace. */
  point: string;
  /** Where the history of this workspace stood at its opening; absent until it is open. */
  anchor?: string;
}

const KEY = 'jalons.replaced';

type History = Pick<Store, 'undoStack' | 'redoStack'>;

/** Where a history stands: its last gesture, and how many wait to be redone. */
export const anchorOf = (store: History): string => `${store.undoStack().at(-1)?.id ?? ''}|${store.redoStack().length}`;

export function readReplaced(memory: DeviceMemory): Replaced | null {
  try {
    const held = JSON.parse(memory.get(KEY) ?? 'null') as Partial<Replaced> | null;
    if (!held || typeof held.point !== 'string' || (held.direction !== 'undo' && held.direction !== 'redo')) return null;
    return { direction: held.direction, kind: held.kind === 'import' ? 'import' : 'restore', point: held.point, ...(typeof held.anchor === 'string' ? { anchor: held.anchor } : {}) };
  } catch {
    return null;
  }
}

export const writeReplaced = (memory: DeviceMemory, step: Replaced | null): void => memory.set(KEY, JSON.stringify(step));

/** Called once the workspace is open: the step made just before starts from where its history stands now. */
export function anchorReplaced(memory: DeviceMemory, store: History): void {
  const step = readReplaced(memory);
  if (step && step.anchor === undefined) writeReplaced(memory, { ...step, anchor: anchorOf(store) });
}

/** The replacement Ctrl+Z (or Ctrl+Y) takes now: the one made since the last gesture of the data, if any. */
export function replacedStep(memory: DeviceMemory, store: History, direction: Replaced['direction']): Replaced | undefined {
  const step = readReplaced(memory);
  if (!step || step.direction !== direction || step.anchor === undefined) return undefined;
  const now = anchorOf(store);
  // To take it back, the gestures made since must be undone (they then wait to be redone); to make it again, those undone since must be redone.
  const place = (anchor: string): string => (direction === 'undo' ? anchor.slice(0, anchor.lastIndexOf('|')) : anchor);
  return place(step.anchor) === place(now) ? step : undefined;
}

/** What the step becomes once taken: the same replacement, the other way. */
export const reversed = (step: Replaced): Pick<Replaced, 'direction' | 'kind'> => ({ direction: step.direction === 'undo' ? 'redo' : 'undo', kind: step.kind });
