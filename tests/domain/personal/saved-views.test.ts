import { describe, expect, it } from 'vitest';
import {
  copyName, DELIVERED_VIEW, isViewModified, savedViewOf, selectionProblem, startingView, viewEditProblem, viewNameProblem,
  visibleViews, VIEW_NAME_MAX, type SavedView,
} from '../../../src/domain/personal/saved-views';

const view = (id: string, name: string, extra: Partial<SavedView> = {}): SavedView => ({
  id, owner: 'alex', scope: 'personal', target: 'grid:task', name, state: { sort: [] }, workspaceDefault: false, ...extra,
});

describe('saved views: the rules carried from the Tracker (R-SMX-76..80, R-SMX-82, R-SMX-83)', () => {
  it('shows a user his own views and the shared ones of the screen, by name — C-SMX-16', () => {
    const all = [
      view('1', 'Zeta'), view('2', 'alpha'), view('3', 'Hidden', { owner: 'sam' }), view('4', 'Team', { owner: 'sam', scope: 'shared' }),
      view('5', 'Other screen', { target: 'grid:phase' }),
    ];
    expect(visibleViews(all, 'grid:task', 'alex').map((v) => v.name)).toEqual(['alpha', 'Team', 'Zeta']);
    expect(visibleViews(all, 'grid:task', 'sam').map((v) => v.name)).toEqual(['Hidden', 'Team']);
    expect(visibleViews(all, 'grid:phase', 'alex').map((v) => v.name)).toEqual(['Other screen']);
  });

  it('reads a stored record, an unknown scope being personal', () => {
    expect(savedViewOf({ id: 'v1', _v: 1, owner: 'alex', scope: 'everyone', target: 't', name: 'N', state: { a: 1 } }))
      .toEqual({ id: 'v1', owner: 'alex', scope: 'personal', target: 't', name: 'N', state: { a: 1 }, workspaceDefault: false });
  });

  it('requires a name, refuses the reserved one, more than 60 characters and a twin on the same screen — R-SMX-77, C-SMX-17, C-SMX-18', () => {
    const mine = [view('1', 'Budget review')];
    expect(viewNameProblem('   ', mine)).toMatchObject({ code: 'VIEW_NO_NAME', message: 'A view needs a name.' });
    expect(viewNameProblem(' standard ', mine)).toMatchObject({ code: 'VIEW_RESERVED_NAME' });
    expect(viewNameProblem('Vue standard', mine, { reserved: ['Vue standard'] })).toMatchObject({ code: 'VIEW_RESERVED_NAME' });
    expect(viewNameProblem('x'.repeat(VIEW_NAME_MAX + 1), mine)).toMatchObject({ code: 'VIEW_NAME_LONG', message: 'A view name has 60 characters at most.' });
    expect(viewNameProblem('x'.repeat(VIEW_NAME_MAX), mine)).toBeNull();
    expect(viewNameProblem('BUDGET  review', mine)).toMatchObject({
      code: 'VIEW_NAME_TAKEN', message: "A view of this screen is already named 'BUDGET  review'. Choose another name.",
    });
    // Renaming a view to its own name is not a twin; another screen may bear the same name.
    expect(viewNameProblem('budget review', mine, { exceptId: '1' })).toBeNull();
    expect(viewNameProblem('Budget review', [])).toBeNull();
  });

  it('refuses the characters the pack names, none without a pack — R-SMX-77, C-SMX-19 (Dom_Views.NameProblem)', () => {
    expect(viewNameProblem('Late | mine', [])).toBeNull();
    expect(viewNameProblem('Late | mine', [], { signs: ['|'] })).toMatchObject({ code: 'VIEW_NAME_SIGN', message: "A view name cannot hold the character '|'." });
  });

  it('never lets the delivered view, nor the view of another user, be changed — R-SMX-76', () => {
    expect(viewEditProblem(undefined, 'alex')).toMatchObject({ code: 'VIEW_DELIVERED' });
    expect(viewEditProblem(view('1', 'Team', { owner: 'sam', scope: 'shared' }), 'alex')).toMatchObject({ code: 'VIEW_NOT_OWNER' });
    expect(viewEditProblem(view('1', 'Mine'), 'alex')).toBeNull();
  });

  it('opens a screen with the choice of the user, else the default of the workspace, else the delivered view — R-SMX-76, C-SMX-14, C-SMX-15', () => {
    const views = [view('1', 'Mine'), view('2', 'Team', { scope: 'shared', workspaceDefault: true })];
    expect(startingView(views, undefined)).toBe('2');
    expect(startingView(views, '1')).toBe('1');
    expect(startingView(views, DELIVERED_VIEW)).toBe(DELIVERED_VIEW);
    // An unknown choice (a view deleted since) falls back; no view at all is the delivered one.
    expect(startingView(views, 'gone')).toBe('2');
    expect(startingView([view('1', 'Mine')], 'gone')).toBe(DELIVERED_VIEW);
    // A default flag on a view that is no longer shared does not count.
    expect(startingView([view('3', 'Old', { workspaceDefault: true })], undefined)).toBe(DELIVERED_VIEW);
  });

  it('marks a view as modified when what the screen shows differs from it — R-SMX-80', () => {
    const saved = { sort: [{ column: 'name', direction: 'asc' }], filters: {} };
    expect(isViewModified({ sort: [{ column: 'name', direction: 'asc' }], filters: {} }, saved)).toBe(false);
    expect(isViewModified({ sort: [{ column: 'name', direction: 'desc' }], filters: {} }, saved)).toBe(true);
  });

  it('names a copy so that no visible view bears its name', () => {
    const views = [view('1', 'Plan'), view('2', 'Plan (copy)')];
    expect(copyName('Plan', views)).toBe('Plan (copy 2)');
    expect(copyName('Plan', views, 'copie')).toBe('Plan (copie)');
    expect(copyName('x'.repeat(60), []).length).toBe(VIEW_NAME_MAX);
  });

  it('asks for exactly one view to edit, at least one to delete — R-SMX-83', () => {
    expect(selectionProblem('one', 2)).toMatchObject({ message: 'Select exactly one view.' });
    expect(selectionProblem('one', 1)).toBeNull();
    expect(selectionProblem('some', 0)).toMatchObject({ message: 'Select at least one view.' });
    expect(selectionProblem('some', 3)).toBeNull();
  });
});
