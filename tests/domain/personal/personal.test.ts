import { describe, expect, it } from 'vitest';
import {
  addWidget, DASHBOARD_COLUMNS, moveWidget, readLayout, removeWidget, resizeWidget, setWidgetOptions, widgetMoves, WIDGET_MAX_ROWS,
} from '../../../src/domain/personal/dashboard';
import { firstWeekday, formatDate, numberSigns, resolveTheme, weekStartFor, withNumberSigns } from '../../../src/domain/personal/formats';
import {
  arrangeTabs, isFavourite, isPinned, moveTab, orderedFavourites, readFavourites, readTabChoice, setTabHidden, toggleFavourite,
  togglePinned, NO_TAB_CHOICE,
} from '../../../src/domain/personal/navigation';
import { cleanInitials, colorOf, initialsOf, profileNameProblem, profileOf, PROFILE_COLORS } from '../../../src/domain/personal/profiles';
import { parseDate, parseDateEntry } from '../../../src/domain/util/dates';
import { editText, formatValue, parseEntry, type FormatOptions } from '../../../src/domain/records/entry';

describe('profiles', () => {
  it('draws initials and a colour from a name', () => {
    expect(initialsOf('Alex Martin')).toBe('AM');
    expect(initialsOf('Moi')).toBe('MO');
    expect(initialsOf('jean-pierre de la tour')).toBe('JT');
    expect(initialsOf('  ')).toBe('?');
    expect(PROFILE_COLORS).toContain(colorOf('Alex'));
    expect(colorOf('Alex')).toBe(colorOf(' alex '));
    expect(cleanInitials(' abcd ', 'Alex')).toBe('ABC');
    expect(cleanInitials('', 'Alex Martin')).toBe('AM');
  });

  it('reads a stored profile, filling what is missing', () => {
    expect(profileOf({ id: 'u1', _v: 1, name: 'Sam Lee' })).toEqual({ id: 'u1', name: 'Sam Lee', initials: 'SL', color: colorOf('Sam Lee') });
    expect(profileOf({ id: 'u1', _v: 1, name: 'Sam', initials: 'S', color: '#112233' })).toMatchObject({ initials: 'S', color: '#112233' });
  });

  it('requires a name no other profile bears', () => {
    const others = [{ id: 'u1', name: 'Alex', initials: 'AL', color: '#000000' }];
    expect(profileNameProblem(' ', others)).toMatchObject({ code: 'PROFILE_NO_NAME' });
    expect(profileNameProblem('ALEX', others)).toMatchObject({ code: 'PROFILE_NAME_TAKEN' });
    expect(profileNameProblem('alex', others, 'u1')).toBeNull();
    expect(profileNameProblem('x'.repeat(61), others)).toMatchObject({ code: 'PROFILE_NAME_LONG' });
  });
});

describe('dashboard layout', () => {
  const known = new Set(['counts', 'note', 'late']);

  it('reads a stored layout: unknown widgets are dropped and said, sizes brought within the grid, ids made unique', () => {
    const read = readLayout({ widgets: [
      { id: 'a', type: 'counts', columns: 40, rows: 0 }, { id: 'a', type: 'note', columns: 3, rows: 2, options: { text: 'hi' } },
      { id: 'x', type: 'gone', columns: 2, rows: 1 }, 'nonsense', { type: 'late' },
    ] }, known)!;
    expect(read.dropped).toEqual(['gone']);
    expect(read.layout.widgets).toEqual([
      { id: 'a', type: 'counts', columns: DASHBOARD_COLUMNS, rows: 1 }, { id: 'note-2', type: 'note', columns: 3, rows: 2, options: { text: 'hi' } },
      { id: 'late', type: 'late', columns: 4, rows: 2 },
    ]);
    expect(readLayout(undefined, known)).toBeNull();
    expect(readLayout({ widgets: 'no' }, known)).toBeNull();
  });

  it('adds, removes, moves and resizes without ever changing the layout it was given', () => {
    const empty = { version: 1, widgets: [] };
    const one = addWidget(empty, 'counts');
    const two = addWidget(one, 'counts', { columns: 6, rows: 1 });
    const three = addWidget(two, 'note', undefined, { text: '' });
    expect(empty.widgets).toEqual([]);
    expect(three.widgets.map((w) => w.id)).toEqual(['counts', 'counts-2', 'note']);
    expect(moveWidget(three, 'note', -1).widgets.map((w) => w.id)).toEqual(['counts', 'note', 'counts-2']);
    expect(moveWidget(three, 'note', 1)).toBe(three);
    expect(moveWidget(three, 'counts', -1)).toBe(three);
    expect(removeWidget(three, 'counts-2').widgets.map((w) => w.id)).toEqual(['counts', 'note']);
    const wide = resizeWidget(three, 'counts-2', { columns: 100, rows: 100 });
    expect(wide.widgets[1]).toMatchObject({ columns: DASHBOARD_COLUMNS, rows: WIDGET_MAX_ROWS });
    expect(resizeWidget(three, 'counts-2', { columns: -100, rows: -100 }).widgets[1]).toMatchObject({ columns: 2, rows: 1 });
    expect(setWidgetOptions(three, 'note', { text: 'Call' }).widgets[2]!.options).toEqual({ text: 'Call' });
    expect(widgetMoves(three, 'counts')).toMatchObject({ earlier: false, later: true, wider: true, narrower: true });
    expect(widgetMoves(wide, 'counts-2')).toMatchObject({ wider: false, taller: false, shorter: true });
    expect(widgetMoves(three, 'nope')).toMatchObject({ earlier: false, later: false });
  });
});

describe('formats of the user', () => {
  it('writes a stored date as the user reads it', () => {
    expect(formatDate('2027-01-31', 'iso')).toBe('2027-01-31');
    expect(formatDate('2027-01-31', 'dmy')).toBe('31/01/2027');
    expect(formatDate('2027-01-31', 'mdy')).toBe('01/31/2027');
    expect(formatDate('2027-01-31', 'dots')).toBe('31.01.2027');
    expect(formatDate('2027-01-31 14:05:09', 'dmy')).toBe('31/01/2027 14:05:09');
    expect(formatDate('soon', 'dmy')).toBe('soon');
  });

  it('writes numbers with the signs of the user', () => {
    expect(withNumberSigns('1234567.5', numberSigns('space-comma'))).toBe('1 234 567,5');
    expect(withNumberSigns('-1234.50', numberSigns('comma-point'))).toBe('-1,234.50');
    expect(withNumberSigns('1234.5', numberSigns('point-comma'))).toBe('1.234,5');
    expect(withNumberSigns('1234.5', numberSigns('plain'))).toBe('1234.5');
    expect(withNumberSigns('12 %', numberSigns('space-comma'))).toBe('12 %');
    expect(withNumberSigns('n/a', numberSigns('space-comma'))).toBe('n/a');
  });

  it('starts the week on the day the user chose', () => {
    expect(firstWeekday('monday')).toBe(1);
    // 2026-11-11 is a Wednesday.
    expect(weekStartFor('2026-11-11', 'monday')).toBe('2026-11-09');
    expect(weekStartFor('2026-11-11', 'sunday')).toBe('2026-11-08');
    expect(weekStartFor('2026-11-11', 'saturday')).toBe('2026-11-07');
    expect(weekStartFor('2026-11-08', 'sunday')).toBe('2026-11-08');
  });

  it('shows a value in the formats of the user, and still edits it in the writing that reads back everywhere', () => {
    const date = { key: 'due', label: 'Due', kind: 'date' as const };
    const amount = { key: 'budget', label: 'Budget', kind: 'money' as const };
    const number = { key: 'load', label: 'Load', kind: 'number' as const };
    const opts: FormatOptions = { group: ' ', decimal: ',', date: (iso: string) => formatDate(iso, 'dmy') };
    expect(formatValue(date, '2027-01-31', opts)).toBe('31/01/2027');
    expect(formatValue(amount, 123456789, opts)).toBe('1 234 567,89');
    expect(formatValue(number, 1234.5, opts)).toBe('1 234,5');
    expect(formatValue({ ...number, kind: 'percent' }, 12.5, opts)).toBe('12,5 %');
    expect(formatValue(date, '2027-01-31')).toBe('2027-01-31');
    expect(editText(date, '2027-01-31', opts)).toBe('2027-01-31');
    expect(editText(number, 1234.5, opts)).toBe('1234.5');
  });

  it('reads a typed date month first only for the user who writes it so — R-SCH-21', () => {
    expect(parseDate('03/04/2027')).toBe('2027-04-03');
    expect(parseDate('03/04/2027', { monthFirst: true })).toBe('2027-03-04');
    // A number over 12 is the day, whatever the order.
    expect(parseDate('31/01/2027', { monthFirst: true })).toBe('2027-01-31');
    expect(parseDate('01/31/2027')).toBe('2027-01-31');
    expect(parseDateEntry('03/04/2027', { monthFirst: true })).toBe('2027-03-04');
    expect(parseDate('2027-03-04', { monthFirst: true })).toBe('2027-03-04');
    const field = { key: 'due', label: 'Due', kind: 'date' as const };
    expect(parseEntry(field, '03/04/2027', { monthFirst: true })).toEqual({ ok: true, value: '2027-03-04' });
    expect(parseEntry(field, '03/04/2027')).toEqual({ ok: true, value: '2027-04-03' });
  });
});

describe('theme of the user', () => {
  it('follows the device only when the user asks for it', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });
});

describe('navigation of the user', () => {
  const tabs = [{ id: 'tasks' }, { id: 'phases' }, { id: 'gates' }];

  it('orders and hides the tabs of a project; a tab never placed keeps its rank, a tab that is gone is ignored', () => {
    expect(arrangeTabs(tabs, NO_TAB_CHOICE).map((t) => t.id)).toEqual(['tasks', 'phases', 'gates']);
    const choice = { order: ['gates', 'old', 'tasks'], hidden: ['tasks'] };
    expect(arrangeTabs(tabs, choice).map((t) => t.id)).toEqual(['gates', 'phases']);
    expect(arrangeTabs(tabs, choice, true).map((t) => t.id)).toEqual(['gates', 'phases', 'tasks']);
    // Hiding everything shows everything: a user never ends up without a tab.
    expect(arrangeTabs(tabs, { order: [], hidden: ['tasks', 'phases', 'gates'] }).map((t) => t.id)).toEqual(['tasks', 'phases', 'gates']);
    expect(readTabChoice({ order: ['a', 3], hidden: 'x' })).toEqual({ order: ['a'], hidden: [] });
  });

  it('moves a tab and hides it', () => {
    const moved = moveTab(['tasks', 'phases', 'gates'], NO_TAB_CHOICE, 'gates', -1);
    expect(moved.order).toEqual(['tasks', 'gates', 'phases']);
    expect(moveTab(['tasks', 'phases'], NO_TAB_CHOICE, 'tasks', -1)).toBe(NO_TAB_CHOICE);
    expect(setTabHidden(moved, 'phases', true).hidden).toEqual(['phases']);
    expect(setTabHidden(setTabHidden(moved, 'phases', true), 'phases', false).hidden).toEqual([]);
  });

  it('keeps favourites and pinned records, pinned first', () => {
    let list = toggleFavourite([], 'project', 'P1');
    list = toggleFavourite(list, 'project', 'P2');
    list = togglePinned(list, 'project', 'P2');
    list = togglePinned(list, 'workItem', 'T1');
    expect(isFavourite(list, 'project', 'P1')).toBe(true);
    expect(isPinned(list, 'project', 'P1')).toBe(false);
    expect(isPinned(list, 'workItem', 'T1')).toBe(true);
    expect(orderedFavourites(list).map((f) => f.id)).toEqual(['P2', 'T1', 'P1']);
    expect(togglePinned(list, 'project', 'P2')).toContainEqual({ entity: 'project', id: 'P2' });
    expect(toggleFavourite(list, 'project', 'P1').map((f) => f.id)).toEqual(['P2', 'T1']);
    expect(readFavourites([{ entity: 'a', id: '1' }, { entity: 'a', id: '1', pinned: true }, { id: 2 }, null])).toEqual([{ entity: 'a', id: '1' }]);
    expect(readFavourites('x')).toEqual([]);
  });
});
