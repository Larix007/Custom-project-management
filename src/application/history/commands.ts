// The history as commands: undo and redo of the last gesture, offered like any
// other command (menus, palette, Ctrl+Z / Ctrl+Y). The store keeps the history
// itself; the use cases here only ask it (R-APP-20..27). Ctrl+Z undoes the
// last gesture of the user: the application's own entries are left alone.
import type { Command } from '../commands/registry';
import { lastUserGesture } from './panel';

/** The built-in undo and redo commands: their label names the gesture (R-APP-22). */
export function undoCommands(): Command[] {
  const top = (stack: { label: string }[]): string | undefined => stack[stack.length - 1]?.label;
  return [
    {
      id: 'core.undo',
      label: (ctx) => {
        const label = lastUserGesture(ctx.services.store.undoStack())?.label;
        return label ? `Undo ${label}` : 'Undo';
      },
      writes: true,
      undoable: false,
      shortcut: 'Ctrl+Z',
      group: 'edit',
      enabled: (ctx) => (lastUserGesture(ctx.services.store.undoStack()) ? true : 'Undo: nothing to undo'),
      run(ctx) {
        const result = ctx.services.store.undo();
        if (!result.ok) throw Object.assign(new Error(result.refusal.message), { refusal: result.refusal });
      },
    },
    {
      id: 'core.redo',
      label: (ctx) => {
        const label = top(ctx.services.store.redoStack());
        return label ? `Redo ${label}` : 'Redo';
      },
      writes: true,
      undoable: false,
      shortcut: 'Ctrl+Y',
      group: 'edit',
      enabled: (ctx) => (ctx.services.store.redoStack().length > 0 ? true : 'Redo: nothing to redo'),
      run(ctx) {
        const result = ctx.services.store.redo();
        if (!result.ok) throw Object.assign(new Error(result.refusal.message), { refusal: result.refusal });
      },
    },
  ];
}
