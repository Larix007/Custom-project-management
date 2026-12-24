// The stack of floating layers and the room of the notes: the rules behind
// three defects of the kit (a question under a dialog, Escape with the focus
// outside, a note over the last row of a view).
import { describe, expect, it } from 'vitest';
import { createLayerStack, escapeCloses, focusReturns, layerRank, SCRIM_BASE, SCRIM_FRONT, scrimZIndex } from '../../../src/ui/kit/layer-rules';
import { noteRoom } from '../../../src/ui/kit/notify-rules';

describe('dialogs pile up in the order they open (R-APP-68, R-APP-39)', () => {
  it('R-APP-68 a question asked while a dialog shows stands in front of it: its scrim is above', () => {
    const stack = createLayerStack();
    const dialog = stack.push(() => {}, { modal: true });
    const question = stack.push(() => {}, { modal: true });
    expect([dialog.depth, question.depth]).toEqual([0, 1]);
    expect(scrimZIndex(question.depth)).toBeGreaterThan(scrimZIndex(dialog.depth));
    expect(stack.isFront(question)).toBe(true);
    expect(stack.isFront(dialog)).toBe(false);
    // Once the question is answered, the dialog is in front again; a next question is above it once more.
    stack.remove(question);
    expect(stack.isFront(dialog)).toBe(true);
    expect(stack.push(() => {}, { modal: true }).depth).toBe(1);
  });

  it('R-APP-68 a dialog opened after a deeper one was closed still stands in front of every dialog open', () => {
    const stack = createLayerStack();
    const first = stack.push(() => {}, { modal: true });
    const second = stack.push(() => {}, { modal: true });
    stack.remove(first);
    const third = stack.push(() => {}, { modal: true });
    expect(third.depth).toBeGreaterThan(second.depth);
    expect(stack.modals()).toBe(2);
  });

  it('R-APP-68 R-APP-39 a question that waits stays in front of a dialog drawn after it (the dialog it was asked from, drawn again)', () => {
    const stack = createLayerStack();
    const closed: string[] = [];
    // The window closes on its confirmation and asks to tell the result; the list behind it is drawn again afterwards.
    const question = stack.push(() => closed.push('question'), { modal: true, front: true });
    const redrawn = stack.push(() => closed.push('dialog'), { modal: true });
    expect(scrimZIndex(question.depth, question.front)).toBeGreaterThan(scrimZIndex(redrawn.depth, redrawn.front));
    expect(layerRank(question)).toBeGreaterThan(layerRank(redrawn));
    expect([stack.isFront(question), stack.isFront(redrawn)]).toEqual([true, false]);
    // Escape answers the question, never the dialog under it.
    stack.top()?.close();
    expect(closed).toEqual(['question']);
    stack.remove(question);
    expect(stack.isFront(redrawn)).toBe(true);
    expect(stack.top()).toBe(redrawn);
    // A second question over the first one is in front of it; a list opened by the question is the top layer.
    const one = stack.push(() => {}, { modal: true, front: true });
    const two = stack.push(() => {}, { modal: true, front: true });
    expect(scrimZIndex(two.depth, true)).toBeGreaterThan(scrimZIndex(one.depth, true));
    const list = stack.push(() => {});
    expect(stack.top()).toBe(list);
  });

  it('R-APP-68 the scrim of a dialog stays under the lists it opens itself (z-index 120) however deep', () => {
    expect(scrimZIndex(0)).toBe(SCRIM_BASE);
    expect(scrimZIndex(3)).toBe(113);
    // The ordinary dialogs stop under the ranks kept for the dialogs that wait for an answer.
    expect(scrimZIndex(50)).toBe(SCRIM_FRONT - 1);
    expect([scrimZIndex(0, true), scrimZIndex(1, true), scrimZIndex(50, true)]).toEqual([SCRIM_FRONT, 118, 119]);
    expect(scrimZIndex(-1)).toBe(SCRIM_BASE);
  });

  it('R-APP-68 a menu or a popover is no dialog: it never counts in the pile', () => {
    const stack = createLayerStack();
    const menu = stack.push(() => {});
    const dialog = stack.push(() => {}, { modal: true });
    expect([menu.modal, menu.depth, dialog.depth]).toEqual([false, 0, 0]);
    expect(stack.isFront(menu)).toBe(false);
    expect(stack.top()).toBe(dialog);
    expect(stack.size()).toBe(2);
  });
});

describe('Escape = Cancel wherever the focus is (R-APP-68)', () => {
  it('R-APP-68 Escape closes the dialog when the focus was left outside it, even in a cell that keeps Escape for itself', () => {
    expect(escapeCloses({ topModal: true, targetInTop: false, targetLocal: true })).toBe(true);
    expect(escapeCloses({ topModal: true, targetInTop: false, targetLocal: false })).toBe(true);
  });

  it('R-APP-68 a control inside the dialog that gives Escape a meaning keeps it; so does one under a menu', () => {
    expect(escapeCloses({ topModal: true, targetInTop: true, targetLocal: true })).toBe(false);
    expect(escapeCloses({ topModal: false, targetInTop: false, targetLocal: true })).toBe(false);
    expect(escapeCloses({ topModal: false, targetInTop: false, targetLocal: false })).toBe(true);
  });

  it('R-APP-68 the focus comes back into the dialog in front, unless it went to a list the dialog opened', () => {
    expect(focusReturns({ isTopModal: true, targetInDialog: false, targetInFloatingLayer: false })).toBe(true);
    expect(focusReturns({ isTopModal: true, targetInDialog: true, targetInFloatingLayer: false })).toBe(false);
    expect(focusReturns({ isTopModal: true, targetInDialog: false, targetInFloatingLayer: true })).toBe(false);
    expect(focusReturns({ isTopModal: false, targetInDialog: false, targetInFloatingLayer: false })).toBe(false);
  });
});

describe('notes never cover the last row of a view (R-APP-39)', () => {
  it('R-APP-39 the page leaves under itself the height of the notes shown at the bottom, their margin and a gap', () => {
    expect(noteRoom('bottom', 36)).toBe(64);
    expect(noteRoom('bottom-start', 80.2)).toBe(109);
    expect(noteRoom('bottom-end', 36)).toBe(64);
  });

  it('R-APP-39 no note, or notes shown at the top: no room is taken', () => {
    expect(noteRoom('bottom', 0)).toBe(0);
    expect(noteRoom('top', 36)).toBe(0);
  });
});
