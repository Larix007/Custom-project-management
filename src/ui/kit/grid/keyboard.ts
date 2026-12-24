// What a key does in a grid (architecture § 8 bis B): arrows move, Shift
// extends, Enter or F2 edits, typing replaces, Escape cancels, Tab moves on.
// Pure: the component applies the action.
import type { KeyStroke } from '../../../core/commands';
import type { Jump } from './selection';

export type GridAction =
  | { type: 'move'; dRow: number; dCol: number; extend: boolean }
  | { type: 'jump'; to: Jump; extend: boolean }
  | { type: 'tab'; backwards: boolean }
  /** `replaceWith`: the character typed, which replaces the content (typing over a cell). */
  | { type: 'edit'; replaceWith?: string }
  /** Leaves the editor keeping what was typed, then moves. */
  | { type: 'commit'; then: 'down' | 'up' | 'right' | 'left' | 'stay' }
  | { type: 'cancel' }
  | { type: 'clear' }
  | { type: 'selectAll' }
  | { type: 'selectRow' }
  | { type: 'copy' }
  | { type: 'cut' }
  /** Space on a cell: checks a box, opens a list. */
  | { type: 'toggle' };

export interface GridKeyState {
  /** A cell editor is open. */
  editing: boolean;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
};

/** The action of a key stroke, or null when the grid leaves the key to the browser or to the editor. */
export function gridKeyAction(stroke: KeyStroke, state: GridKeyState): GridAction | null {
  const ctrl = stroke.ctrlKey === true || stroke.metaKey === true;
  const shift = stroke.shiftKey === true;
  const key = stroke.key;

  if (state.editing) {
    if (key === 'Enter') return { type: 'commit', then: ctrl ? 'stay' : shift ? 'up' : 'down' };
    if (key === 'Tab') return { type: 'commit', then: shift ? 'left' : 'right' };
    if (key === 'Escape') return { type: 'cancel' };
    // Arrows, Home, End and the letters belong to the editor.
    return null;
  }

  if (stroke.altKey) return null;
  const arrow = ARROWS[key];
  if (arrow) {
    if (ctrl) {
      const to: Jump = key === 'ArrowUp' ? 'top' : key === 'ArrowDown' ? 'bottom' : key === 'ArrowLeft' ? 'rowStart' : 'rowEnd';
      return { type: 'jump', to, extend: shift };
    }
    return { type: 'move', dRow: arrow[0], dCol: arrow[1], extend: shift };
  }
  switch (key) {
    case 'Home': return { type: 'jump', to: ctrl ? 'first' : 'rowStart', extend: shift };
    case 'End': return { type: 'jump', to: ctrl ? 'last' : 'rowEnd', extend: shift };
    case 'PageUp': return { type: 'jump', to: 'pageUp', extend: shift };
    case 'PageDown': return { type: 'jump', to: 'pageDown', extend: shift };
    case 'Tab': return ctrl ? null : { type: 'tab', backwards: shift };
    case 'Enter': return ctrl ? null : { type: 'edit' };
    case 'F2': return { type: 'edit' };
    case 'Delete': case 'Backspace': return ctrl ? null : { type: 'clear' };
    case ' ': return ctrl ? null : shift ? { type: 'selectRow' } : { type: 'toggle' };
    default: break;
  }
  if (ctrl) {
    const letter = key.toLowerCase();
    if (letter === 'a') return { type: 'selectAll' };
    if (letter === 'c') return { type: 'copy' };
    if (letter === 'x') return { type: 'cut' };
    // Ctrl+V is left to the browser: the paste event carries the text.
    return null;
  }
  // A printable character starts an edit that replaces the content.
  if (key.length === 1) return { type: 'edit', replaceWith: key };
  return null;
}
