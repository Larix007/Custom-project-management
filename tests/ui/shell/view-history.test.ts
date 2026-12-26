// VIEW-STATE-GESTURES-NOT-IN-HISTORY (architecture § 8 bis A): the arrangement of a table - sort, filter, columns
// hidden or frozen, grouping, a view applied - is undone by Ctrl+Z and redone by Ctrl+Y, in the order of the gestures.
import { describe, expect, it } from 'vitest';
import { EMPTY_VIEW, type GridViewState } from '../../../src/ui/kit/grid';
import { setColumnPin, setColumnWidth, spelledOut } from '../../../src/ui/kit/grid/view-state';
import { createViewHistory, EMPTY_VIEW_HISTORY, recorded, viewChangeKind, type ViewShown, type ViewStep } from '../../../src/ui/shell/view-history';

const shown = (change: Partial<GridViewState> = {}, viewId = 'delivered'): ViewShown => ({ viewId, state: { ...EMPTY_VIEW, ...change } });
const SORTED = shown({ sort: [{ columnId: 'name', dir: 'asc' }] });
const FILTERED = shown({ filters: { name: { kind: 'text', contains: 'a' } } });

/** The gestures of the data, as the store keeps them. */
function data() {
  const undo: { id: string }[] = [];
  const redo: { id: string }[] = [];
  const listeners: (() => void)[] = [];
  const changed = (): void => listeners.forEach((listener) => listener());
  return {
    undoStack: () => undo, redoStack: () => redo, subscribe: (fn: () => void) => void listeners.push(fn),
    write(id: string) { undo.push({ id }); redo.length = 0; changed(); },
    undo() { const entry = undo.pop(); if (entry) redo.push(entry); changed(); },
    redo() { const entry = redo.pop(); if (entry) undo.push(entry); changed(); },
  };
}

describe('what an arrangement is (VIEW-STATE-GESTURES-NOT-IN-HISTORY)', () => {
  it('names the gesture: sort, filter, grouping, frozen, columns, a view applied', () => {
    expect(viewChangeKind(shown(), SORTED)).toBe('sort');
    expect(viewChangeKind(shown(), FILTERED)).toBe('filter');
    expect(viewChangeKind(shown(), shown({ groupBy: ['status'] }))).toBe('group');
    expect(viewChangeKind(shown(), shown({ collapsed: ['status:Open'] }))).toBe('group');
    expect(viewChangeKind(shown(), shown({ frozenRows: 2 }))).toBe('freeze');
    expect(viewChangeKind(shown(), shown({ columns: [{ id: 'name', pin: 'left' }] }))).toBe('freeze');
    expect(viewChangeKind(shown(), shown({ columns: [{ id: 'name', hidden: true }] }))).toBe('columns');
    expect(viewChangeKind(shown(), shown({ columns: [{ id: 'name', width: 300 }] }))).toBe('columns');
    expect(viewChangeKind(shown(), shown({ sort: SORTED.state.sort }, 'mine'))).toBe('view');
    // A column dropped among the frozen ones takes their pin, or one of the frozen ones changes place: it was moved, not frozen.
    const frozen = shown({ columns: [{ id: 'name', pin: 'left' }, { id: 'due', pin: 'left' }, { id: 'notes' }] });
    expect(viewChangeKind(frozen, shown({ columns: [{ id: 'due', pin: 'left' }, { id: 'name', pin: 'left' }, { id: 'notes' }] }))).toBe('columns');
    expect(viewChangeKind(frozen, shown({ columns: [{ id: 'notes', pin: 'left' }, { id: 'name', pin: 'left' }, { id: 'due', pin: 'left' }] }))).toBe('columns');
    expect(viewChangeKind(frozen, shown({ columns: [{ id: 'name', pin: 'left' }, { id: 'due' }, { id: 'notes' }] }))).toBe('freeze');
    expect(viewChangeKind(shown(), shown({ extra: { mode: 'weeks' } }))).toBe('display');
    // Nothing the user sees changed (a view saved under a name keeps what is shown): no gesture.
    expect(viewChangeKind(shown(), shown())).toBeNull();
    expect(viewChangeKind(SORTED, { ...SORTED, viewId: 'saved-as' })).toBeNull();
  });

  it('names a width changed "columns" and a column frozen "freeze" on a table never arranged, and tells the buttons — F-APP-22', () => {
    // The first gesture on a column writes every column out: compared with the same columns written out, not with an empty state.
    const seeds = [{ id: 'name', width: 200, pin: 'left' as const }, { id: 'due', width: 90 }];
    const store = data();
    const history = createViewHistory(store);
    let told = 0;
    history.subscribe(() => { told += 1; });
    history.attach('grid:task', () => undefined);
    const record = (next: GridViewState): void => history.record('grid:task', shown(), { viewId: 'delivered', state: next }, spelledOut(seeds, EMPTY_VIEW));
    record(setColumnWidth(seeds, EMPTY_VIEW, 'due', 140));
    expect(history.undoable()?.kind).toBe('columns');
    expect(history.undoable()?.before).toEqual(shown());
    record(setColumnPin(seeds, EMPTY_VIEW, 'due', 'left'));
    expect(history.undoable()?.kind).toBe('freeze');
    expect(told).toBe(2);
    history.undo();
    expect(told).toBe(3);
  });

  it('counts as one gesture what is typed in a row in the same filter, and nothing once it is typed back', () => {
    const step = (before: ViewShown, after: ViewShown, at: number): ViewStep => ({ target: 'grid:task', before, after, kind: 'filter', anchor: '', at });
    const longer = shown({ filters: { name: { kind: 'text', contains: 'ab' } } });
    let history = recorded(EMPTY_VIEW_HISTORY, step(shown(), FILTERED, 1000));
    history = recorded(history, step(FILTERED, longer, 1400));
    expect(history.undo).toHaveLength(1);
    expect(history.undo[0]!.before).toEqual(shown());
    expect(history.undo[0]!.after).toEqual(longer);
    // Later, it is another gesture.
    expect(recorded(history, step(longer, FILTERED, 9000)).undo).toHaveLength(2);
    // Typed back at once: nothing to undo.
    expect(recorded(history, step(longer, shown(), 1600)).undo).toHaveLength(0);
  });
});

describe('Ctrl+Z and Ctrl+Y over the data and the arrangement, in the order of the gestures', () => {
  function setup() {
    const store = data();
    let clock = 0;
    const views = createViewHistory(store, () => (clock += 5000));
    const screen: { now: ViewShown } = { now: shown() };
    const detach = views.attach('grid:task', (next) => { screen.now = next; });
    const arrange = (next: ViewShown): void => { views.record('grid:task', screen.now, next); screen.now = next; };
    return { store, views, screen, arrange, detach };
  }

  it('undoes a sort made after an edit before the edit, and redoes them in the order they were made', () => {
    const { store, views, screen, arrange } = setup();
    store.write('edit-1');
    arrange(SORTED);
    expect(views.undoable()?.kind).toBe('sort');
    expect(views.undo()).toBe(true);
    expect(screen.now).toEqual(shown());
    // Then Ctrl+Z is for the data.
    expect(views.undoable()).toBeUndefined();
    store.undo();
    // Ctrl+Y: the edit first (the sort was made after it), then the sort.
    expect(views.redoable()).toBeUndefined();
    store.redo();
    expect(views.redoable()?.kind).toBe('sort');
    expect(views.redo()).toBe(true);
    expect(screen.now).toEqual(SORTED);
    expect(views.undoable()?.kind).toBe('sort');
  });

  it('undoes an edit made after a sort before the sort', () => {
    const { store, views, screen, arrange } = setup();
    arrange(SORTED);
    store.write('edit-1');
    // The edit is the last gesture: Ctrl+Z is not for the sort yet.
    expect(views.undoable()).toBeUndefined();
    store.undo();
    expect(views.undoable()?.kind).toBe('sort');
    expect(views.undo()).toBe(true);
    expect(screen.now).toEqual(shown());
  });

  it('undoes several arrangements one by one, the last first', () => {
    const { views, screen, arrange } = setup();
    arrange(SORTED);
    arrange({ viewId: 'delivered', state: { ...SORTED.state, groupBy: ['status'] } });
    arrange({ viewId: 'delivered', state: { ...SORTED.state, groupBy: ['status'], columns: [{ id: 'notes', hidden: true }] } });
    expect(views.undoable()?.kind).toBe('columns');
    views.undo();
    expect(views.undoable()?.kind).toBe('group');
    views.undo();
    views.undo();
    expect(screen.now).toEqual(shown());
    expect(views.undo()).toBe(false);
    views.redo();
    expect(screen.now).toEqual(SORTED);
  });

  it('forgets what could be redone once a new gesture is made, of the table or of the data', () => {
    const first = setup();
    first.arrange(SORTED);
    first.views.undo();
    first.arrange(FILTERED);
    expect(first.views.redoable()).toBeUndefined();

    const second = setup();
    second.arrange(SORTED);
    second.views.undo();
    second.store.write('edit-1');
    second.store.undo();
    // The edit can be redone; the sort undone before it was made cannot be any more.
    second.store.redo();
    second.store.write('edit-2');
    second.store.undo();
    second.store.undo();
    expect(second.views.redoable()).toBeUndefined();
  });

  it('never rearranges a screen that is no longer shown', () => {
    const { views, arrange, detach } = setup();
    arrange(SORTED);
    detach();
    expect(views.undoable()).toBeUndefined();
    expect(views.undo()).toBe(false);
  });
});
