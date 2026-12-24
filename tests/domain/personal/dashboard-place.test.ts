// Reordering the widgets of a dashboard by drag and drop, beside the buttons.
import { describe, expect, it } from 'vitest';
import { createDashboards } from '../../../src/application/personal/dashboard';
import { dropSide, LAYOUT_VERSION, placeWidget, type DashboardLayout } from '../../../src/domain/personal/dashboard';
import { PREFS } from '../../../src/domain/model/preferences';
import { demoPack, open } from '../../support/config';

const layout = (...ids: string[]): DashboardLayout => ({ version: LAYOUT_VERSION, widgets: ids.map((id) => ({ id, type: id, columns: 4, rows: 2 })) });
const order = (value: DashboardLayout): string[] => value.widgets.map((widget) => widget.id);

describe('a widget dropped on another one takes the place before or after it', () => {
  it('moves forwards and backwards, before or after the target', () => {
    const start = layout('a', 'b', 'c', 'd');
    expect(order(placeWidget(start, 'a', 'c', 'after'))).toEqual(['b', 'c', 'a', 'd']);
    expect(order(placeWidget(start, 'a', 'c', 'before'))).toEqual(['b', 'a', 'c', 'd']);
    expect(order(placeWidget(start, 'd', 'a', 'before'))).toEqual(['d', 'a', 'b', 'c']);
    expect(order(placeWidget(start, 'd', 'b', 'after'))).toEqual(['a', 'b', 'd', 'c']);
  });

  it('leaves the layout as it is when nothing moves: same widget, unknown widget, place already held', () => {
    const start = layout('a', 'b', 'c');
    expect(placeWidget(start, 'a', 'a', 'after')).toBe(start);
    expect(placeWidget(start, 'x', 'a', 'after')).toBe(start);
    expect(placeWidget(start, 'a', 'x', 'after')).toBe(start);
    expect(placeWidget(start, 'a', 'b', 'before')).toBe(start);
    expect(placeWidget(start, 'b', 'a', 'after')).toBe(start);
    expect(start.widgets.map((widget) => widget.id)).toEqual(['a', 'b', 'c']);
  });

  it('the first half of a widget drops before it, the second half after', () => {
    expect(dropSide(110, 100, 200)).toBe('before');
    expect(dropSide(199, 100, 200)).toBe('before');
    expect(dropSide(200, 100, 200)).toBe('after');
    expect(dropSide(290, 100, 200)).toBe('after');
  });

  it('a drop is written as the layout of the user, in the history; a drop that moves nothing writes nothing', async () => {
    const { ws } = await open(demoPack());
    const widgets = new Map([['a', {}], ['b', {}], ['c', {}]]);
    const dashboards = createDashboards(ws.settings, ws.config, () => widgets);
    for (const type of ['a', 'b', 'c']) expect(dashboards.add('home', type).ok).toBe(true);
    const types = (): string[] => dashboards.state('home').layout.widgets.map((widget) => widget.type).filter((type) => widgets.has(type));
    expect(types()).toEqual(['a', 'b', 'c']);
    const version = (): number => ws.store.table('_setting').all().reduce((sum, row) => sum + row._v, 0);
    expect(dashboards.place('home', 'c', 'a', 'before').ok).toBe(true);
    expect(types()).toEqual(['c', 'a', 'b']);
    expect(ws.settings.isStored(PREFS.dashboardHome)).toBe(true);
    expect(ws.store.undoStack().length).toBeGreaterThan(0);
    // Dropped where it already is: nothing is written.
    const before = version();
    expect(dashboards.place('home', 'c', 'a', 'before').ok).toBe(true);
    expect(version()).toBe(before);
    expect(types()).toEqual(['c', 'a', 'b']);
  });
});
