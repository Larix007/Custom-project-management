import { describe, expect, it } from 'vitest';
import { gridKeyAction } from '../../../../src/ui/kit/grid/keyboard';

const nav = { editing: false };
const edit = { editing: true };

describe('grid keyboard', () => {
  // As in a spreadsheet: Ctrl+arrow goes to the edge of the block of filled cells (it used to go to the end of the table).
  it('arrows move, Shift extends, Ctrl jumps to the edge of the data', () => {
    expect(gridKeyAction({ key: 'ArrowDown' }, nav)).toEqual({ type: 'move', dRow: 1, dCol: 0, extend: false });
    expect(gridKeyAction({ key: 'ArrowLeft', shiftKey: true }, nav)).toEqual({ type: 'move', dRow: 0, dCol: -1, extend: true });
    expect(gridKeyAction({ key: 'ArrowUp', ctrlKey: true }, nav)).toEqual({ type: 'edge', dRow: -1, dCol: 0, extend: false });
    expect(gridKeyAction({ key: 'ArrowRight', ctrlKey: true, shiftKey: true }, nav)).toEqual({ type: 'edge', dRow: 0, dCol: 1, extend: true });
    expect(gridKeyAction({ key: 'End', ctrlKey: true, shiftKey: true }, nav)).toEqual({ type: 'jump', to: 'last', extend: true });
    expect(gridKeyAction({ key: 'PageUp', shiftKey: true }, nav)).toEqual({ type: 'jump', to: 'pageUp', extend: true });
    expect(gridKeyAction({ key: 'PageDown', altKey: true }, nav)).toEqual({ type: 'jump', to: 'pageRight', extend: false });
    expect(gridKeyAction({ key: 'PageUp', altKey: true }, nav)).toEqual({ type: 'jump', to: 'pageLeft', extend: false });
    expect(gridKeyAction({ key: 'Home', ctrlKey: true }, nav)).toEqual({ type: 'jump', to: 'first', extend: false });
    expect(gridKeyAction({ key: 'PageDown' }, nav)).toEqual({ type: 'jump', to: 'pageDown', extend: false });
  });

  // As in a spreadsheet: Enter moves down and Shift+Enter up (Enter used to open the editor); F2 edits.
  it('F2 opens the editor, a typed character opens it replacing the content, Enter moves down', () => {
    expect(gridKeyAction({ key: 'Enter' }, nav)).toEqual({ type: 'enter', backwards: false });
    expect(gridKeyAction({ key: 'Enter', shiftKey: true }, nav)).toEqual({ type: 'enter', backwards: true });
    expect(gridKeyAction({ key: 'Enter', ctrlKey: true }, nav)).toEqual({ type: 'fillSelection' });
    expect(gridKeyAction({ key: 'F2' }, nav)).toEqual({ type: 'edit' });
    expect(gridKeyAction({ key: 'a' }, nav)).toEqual({ type: 'edit', replaceWith: 'a' });
    expect(gridKeyAction({ key: '7' }, nav)).toEqual({ type: 'edit', replaceWith: '7' });
    expect(gridKeyAction({ key: 'F5' }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'Shift' }, nav)).toBeNull();
  });

  it('Tab moves to the next cell, Shift+Tab to the one before', () => {
    expect(gridKeyAction({ key: 'Tab' }, nav)).toEqual({ type: 'tab', backwards: false });
    expect(gridKeyAction({ key: 'Tab', shiftKey: true }, nav)).toEqual({ type: 'tab', backwards: true });
  });

  it('Delete clears, Space toggles, Shift+Space selects the row, Ctrl+A everything', () => {
    expect(gridKeyAction({ key: 'Delete' }, nav)).toEqual({ type: 'clear' });
    expect(gridKeyAction({ key: 'Backspace' }, nav)).toEqual({ type: 'clear' });
    expect(gridKeyAction({ key: ' ' }, nav)).toEqual({ type: 'toggle' });
    expect(gridKeyAction({ key: ' ', shiftKey: true }, nav)).toEqual({ type: 'selectRow' });
    expect(gridKeyAction({ key: 'a', ctrlKey: true }, nav)).toEqual({ type: 'selectAll' });
    expect(gridKeyAction({ key: 'c', metaKey: true }, nav)).toEqual({ type: 'copy' });
    expect(gridKeyAction({ key: 'x', ctrlKey: true }, nav)).toEqual({ type: 'cut' });
    expect(gridKeyAction({ key: ' ', ctrlKey: true }, nav)).toEqual({ type: 'selectColumn' });
    expect(gridKeyAction({ key: ' ', ctrlKey: true, shiftKey: true }, nav)).toEqual({ type: 'selectAll' });
  });

  it('Ctrl+D and Ctrl+R fill, Ctrl+F finds, Alt+Down opens the list or the filter, Shift+F10 the menu', () => {
    expect(gridKeyAction({ key: 'd', ctrlKey: true }, nav)).toEqual({ type: 'fill', direction: 'down' });
    expect(gridKeyAction({ key: 'R', ctrlKey: true }, nav)).toEqual({ type: 'fill', direction: 'right' });
    expect(gridKeyAction({ key: 'f', ctrlKey: true }, nav)).toEqual({ type: 'find' });
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true }, nav)).toEqual({ type: 'openList' });
    expect(gridKeyAction({ key: 'F10', shiftKey: true }, nav)).toEqual({ type: 'menu' });
    expect(gridKeyAction({ key: 'ContextMenu' }, nav)).toEqual({ type: 'menu' });
    expect(gridKeyAction({ key: 'F10' }, nav)).toBeNull();
  });

  it('leaves Ctrl+V, Ctrl+Z, Ctrl+K and Escape to the browser and to the application', () => {
    expect(gridKeyAction({ key: 'v', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'z', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'k', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'Escape' }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'y', ctrlKey: true }, nav)).toBeNull();
    // Alt with Shift or Ctrl belongs to the application (move a record up or down), as do Ctrl+Shift+letters.
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true, shiftKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'ArrowUp', altKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'H', ctrlKey: true, shiftKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'Tab', ctrlKey: true }, nav)).toBeNull();
  });

  it('while editing: Enter keeps and goes down, Tab keeps and goes right, Escape cancels, the rest is the editor’s', () => {
    expect(gridKeyAction({ key: 'Enter' }, edit)).toEqual({ type: 'commit', then: 'down' });
    expect(gridKeyAction({ key: 'Enter', shiftKey: true }, edit)).toEqual({ type: 'commit', then: 'up' });
    expect(gridKeyAction({ key: 'Enter', ctrlKey: true }, edit)).toEqual({ type: 'commit', then: 'stay' });
    expect(gridKeyAction({ key: 'Tab' }, edit)).toEqual({ type: 'commit', then: 'right' });
    expect(gridKeyAction({ key: 'Tab', shiftKey: true }, edit)).toEqual({ type: 'commit', then: 'left' });
    expect(gridKeyAction({ key: 'Escape' }, edit)).toEqual({ type: 'cancel' });
    expect(gridKeyAction({ key: 'ArrowLeft' }, edit)).toBeNull();
    expect(gridKeyAction({ key: 'a' }, edit)).toBeNull();
    expect(gridKeyAction({ key: 'Delete' }, edit)).toBeNull();
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true }, edit)).toBeNull();
  });

  it('F-APP-39 Escape then Tab leaves the grid: Tab belongs to the browser again', () => {
    expect(gridKeyAction({ key: 'Escape' }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'Tab' }, nav)).toEqual({ type: 'tab', backwards: false });
    expect(gridKeyAction({ key: 'Tab' }, { editing: false, leaving: true })).toBeNull();
    expect(gridKeyAction({ key: 'Tab', shiftKey: true }, { editing: false, leaving: true })).toBeNull();
    // In an editor Escape still cancels what was typed.
    expect(gridKeyAction({ key: 'Escape' }, { editing: true })).toEqual({ type: 'cancel' });
  });
});
