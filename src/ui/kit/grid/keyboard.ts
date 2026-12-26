// What a key does in a grid (architecture § 8 bis B): the keyboard map of a
// spreadsheet. Arrows move, Shift extends, Ctrl+arrows jump to the edge of
// the data, typing replaces, F2 edits, Enter and Tab keep and move on, Escape
// cancels, Ctrl+D / Ctrl+R / Ctrl+Enter fill, Ctrl+F finds, Alt+Down opens
// the list of the cell or the filter of its column.
// Pure: the component applies the action.
import type { KeyStroke } from '../../../application/commands';
import type { Jump, Step } from './selection';

export type GridAction =
  | { type: 'move'; dRow: number; dCol: number; extend: boolean }
  /** Ctrl+arrow: the edge of the block of data in that direction. */
  | { type: 'edge'; dRow: number; dCol: number; extend: boolean }
  | { type: 'jump'; to: Jump; extend: boolean }
  | { type: 'tab'; backwards: boolean }
  /** Enter outside an editor: the active cell goes down (up with Shift), inside the selected block if there is one. */
  | { type: 'enter'; backwards: boolean }
  /** F2, or a typed character (`replaceWith`) which replaces the content. */
  | { type: 'edit'; replaceWith?: string }
  /** Leaves the editor keeping what was typed, then moves; `stay` (Ctrl+Enter) writes it in every selected cell. */
  | { type: 'commit'; then: Step | 'stay' }
  | { type: 'cancel' }
  | { type: 'clear' }
  | { type: 'selectAll' }
  | { type: 'selectRow' }
  | { type: 'selectColumn' }
  | { type: 'copy' }
  | { type: 'cut' }
  /** Ctrl+D, Ctrl+R: the first row (column) of the selection copied into the rest. */
  | { type: 'fill'; direction: 'down' | 'right' }
  /** Ctrl+Enter outside an editor: the active cell copied into the whole selection. */
  | { type: 'fillSelection' }
  | { type: 'find' }
  /** Alt+Down: the list of the cell, else the filter of its column. */
  | { type: 'openList' }
  /** Shift+F10 or the menu key: the context menu of the active cell. */
  | { type: 'menu' }
  /** Space on a cell: checks a box, opens a list. */
  | { type: 'toggle' };

export interface GridKeyState {
  /** A cell editor is open. */
  editing: boolean;
  /** Escape was the last key typed on a cell: the next Tab leaves the grid instead of going to the next cell (F-APP-39). */
  leaving?: boolean;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
};

/** The action of a key stroke, or null when the grid leaves the key to the browser, to the editor or to the application. */
export function gridKeyAction(stroke: KeyStroke, state: GridKeyState): GridAction | null {
  const ctrl = stroke.ctrlKey === true || stroke.metaKey === true;
  const shift = stroke.shiftKey === true;
  const alt = stroke.altKey === true;
  const key = stroke.key;

  if (state.editing) {
    if (alt) return null;
    if (key === 'Enter') return { type: 'commit', then: ctrl ? 'stay' : shift ? 'up' : 'down' };
    if (key === 'Tab') return { type: 'commit', then: shift ? 'left' : 'right' };
    if (key === 'Escape') return { type: 'cancel' };
    // Arrows, Home, End and the letters belong to the editor.
    return null;
  }

  if (alt) {
    // Alt with Shift or Ctrl, and the other Alt keys, belong to the application (its own shortcuts).
    if (ctrl || shift) return null;
    if (key === 'ArrowDown') return { type: 'openList' };
    if (key === 'PageDown') return { type: 'jump', to: 'pageRight', extend: false };
    if (key === 'PageUp') return { type: 'jump', to: 'pageLeft', extend: false };
    return null;
  }
  const arrow = ARROWS[key];
  if (arrow) return { type: ctrl ? 'edge' : 'move', dRow: arrow[0], dCol: arrow[1], extend: shift };
  switch (key) {
    case 'Home': return { type: 'jump', to: ctrl ? 'first' : 'rowStart', extend: shift };
    case 'End': return { type: 'jump', to: ctrl ? 'last' : 'rowEnd', extend: shift };
    case 'PageUp': return { type: 'jump', to: 'pageUp', extend: shift };
    case 'PageDown': return { type: 'jump', to: 'pageDown', extend: shift };
    case 'Tab': return ctrl || state.leaving ? null : { type: 'tab', backwards: shift };
    case 'Enter': return ctrl ? { type: 'fillSelection' } : { type: 'enter', backwards: shift };
    case 'F2': return { type: 'edit' };
    case 'F10': return shift ? { type: 'menu' } : null;
    case 'ContextMenu': return { type: 'menu' };
    case 'Delete': case 'Backspace': return ctrl ? null : { type: 'clear' };
    case ' ': return ctrl ? (shift ? { type: 'selectAll' } : { type: 'selectColumn' }) : shift ? { type: 'selectRow' } : { type: 'toggle' };
    default: break;
  }
  if (ctrl) {
    if (shift) return null;
    switch (key.toLowerCase()) {
      case 'a': return { type: 'selectAll' };
      case 'c': return { type: 'copy' };
      case 'x': return { type: 'cut' };
      case 'd': return { type: 'fill', direction: 'down' };
      case 'r': return { type: 'fill', direction: 'right' };
      case 'f': return { type: 'find' };
      // Ctrl+V is left to the browser: the paste event carries the clipboard. Ctrl+Z, Ctrl+Y, Ctrl+K: the application.
      default: return null;
    }
  }
  // A printable character starts an edit that replaces the content.
  if (key.length === 1) return { type: 'edit', replaceWith: key };
  return null;
}
