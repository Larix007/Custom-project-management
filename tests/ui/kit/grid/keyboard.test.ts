import { describe, expect, it } from 'vitest';
import { gridKeyAction } from '../../../../src/ui/kit/grid/keyboard';

const nav = { editing: false };
const edit = { editing: true };

describe('grid keyboard', () => {
  it('arrows move, Shift extends, Ctrl jumps to the edge', () => {
    expect(gridKeyAction({ key: 'ArrowDown' }, nav)).toEqual({ type: 'move', dRow: 1, dCol: 0, extend: false });
    expect(gridKeyAction({ key: 'ArrowLeft', shiftKey: true }, nav)).toEqual({ type: 'move', dRow: 0, dCol: -1, extend: true });
    expect(gridKeyAction({ key: 'ArrowUp', ctrlKey: true }, nav)).toEqual({ type: 'jump', to: 'top', extend: false });
    expect(gridKeyAction({ key: 'ArrowRight', ctrlKey: true, shiftKey: true }, nav)).toEqual({ type: 'jump', to: 'rowEnd', extend: true });
    expect(gridKeyAction({ key: 'Home', ctrlKey: true }, nav)).toEqual({ type: 'jump', to: 'first', extend: false });
    expect(gridKeyAction({ key: 'PageDown' }, nav)).toEqual({ type: 'jump', to: 'pageDown', extend: false });
  });

  it('Enter and F2 open the editor; a typed character opens it replacing the content', () => {
    expect(gridKeyAction({ key: 'Enter' }, nav)).toEqual({ type: 'edit' });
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
  });

  it('leaves Ctrl+V, Ctrl+Z, Ctrl+K and Escape to the browser and to the application', () => {
    expect(gridKeyAction({ key: 'v', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'z', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'k', ctrlKey: true }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'Escape' }, nav)).toBeNull();
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true }, nav)).toBeNull();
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
  });
});
