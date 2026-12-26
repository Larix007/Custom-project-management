import { describe, expect, it } from 'vitest';
import { anchorReplaced, readReplaced, replacedStep, reversed, writeReplaced } from '../../../src/ui/shell/replaced';

function memory() {
  const held = new Map<string, string>();
  return { get: (key: string) => held.get(key) ?? null, set: (key: string, value: string) => void held.set(key, value) };
}
const history = (undo: string[], redo: string[] = []) => ({ undoStack: () => undo.map((id) => ({ id, label: id })), redoStack: () => redo.map((id) => ({ id, label: id })) });

describe('a workspace put in the place of another is a gesture (§ 8 bis A)', () => {
  it('is undone by Ctrl+Z once the gestures made since are undone, never before', () => {
    const device = memory();
    writeReplaced(device, { direction: 'undo', kind: 'restore', point: 'P1' });
    // Not open yet: nothing to take back.
    expect(replacedStep(device, history(['a']), 'undo')).toBeUndefined();
    anchorReplaced(device, history(['a']));
    expect(replacedStep(device, history(['a']), 'undo')).toMatchObject({ point: 'P1', kind: 'restore' });
    expect(replacedStep(device, history(['a']), 'redo')).toBeUndefined();
    // A gesture since: it goes first, then the replacement is reached again.
    expect(replacedStep(device, history(['a', 'b']), 'undo')).toBeUndefined();
    expect(replacedStep(device, history(['a'], ['b']), 'undo')).toMatchObject({ point: 'P1' });
  });

  it('is made again by Ctrl+Y after it was taken back', () => {
    const device = memory();
    writeReplaced(device, { point: 'P2', ...reversed({ direction: 'undo', kind: 'import', point: 'P1' }) });
    anchorReplaced(device, history(['x'], ['y']));
    expect(replacedStep(device, history(['x'], ['y']), 'redo')).toMatchObject({ point: 'P2', kind: 'import' });
  });

  it('keeps its place at a later opening, and reads nothing from a damaged note', () => {
    const device = memory();
    writeReplaced(device, { direction: 'undo', kind: 'restore', point: 'P1', anchor: 'a|0' });
    anchorReplaced(device, history(['a', 'b']));
    expect(readReplaced(device)?.anchor).toBe('a|0');
    device.set('jalons.replaced', '{oops');
    expect(readReplaced(device)).toBeNull();
  });
});
