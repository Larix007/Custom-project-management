// Which part of the window of a record is asked for, and where a form was asked from (the list window it returns to).
import { describe, expect, it } from 'vitest';
import { drawerTabs, windowTab } from '../../../../src/ui/views/records/window-state';

describe('the part of a record window that is asked for', () => {
  it('F-SCH-16 F-SCH-30 a command asks for the list window of a record; the drawer reads it once', () => {
    let told = 0;
    const stop = drawerTabs.subscribe(() => { told += 1; });
    drawerTabs.want({ entity: 'activity', id: 'A1', tab: windowTab('tasks') });
    expect(told).toBe(1);
    expect(drawerTabs.take('activity', 'A2')).toBeUndefined();
    expect(drawerTabs.take('task', 'A1')).toBeUndefined();
    expect(drawerTabs.take('activity', 'A1')).toBe('window:tasks');
    expect(drawerTabs.take('activity', 'A1')).toBeUndefined();
    stop();
    drawerTabs.want({ entity: 'activity', id: 'A1', tab: windowTab('tasks') });
    expect(told).toBe(1);
    drawerTabs.take('activity', 'A1');
  });

  it('F-SCH-17 F-SCH-31 a form asked from a list window (Add, Edit) returns to it; a form opened later from elsewhere does not', () => {
    const shown = { entity: 'activity', id: 'A1', tab: windowTab('tasks') };
    drawerTabs.leave(shown, 10_000);
    // The form opens in the same gesture as the list leaves the screen.
    expect(drawerTabs.origin(10_050)).toEqual(shown);
    expect(drawerTabs.origin(10_400)).toEqual(shown);
    // Later, the form comes from somewhere else (the grid of the Schedule, the toolbar).
    expect(drawerTabs.origin(10_401)).toBeUndefined();
    expect(drawerTabs.origin(60_000)).toBeUndefined();
  });
});
