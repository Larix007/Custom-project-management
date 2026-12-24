// A view folder can be deleted without breaking the build (architecture
// § 8 bis C): the shell imports no view, each view folder plugs itself in
// through its `register` function, and src/main.tsx names it on two lines.
// The proof is a real build of the application without the folder.
import { describe, expect, it } from 'vitest';
import { buildWithoutView, viewFolders } from '../../tools/removed-view.mjs';

/** The generic record list and drawer: the other views are built with them (tests/architecture.test.ts, SHARED.views). */
const SHARED_VIEWS = ['records'];
const BUILD_TIMEOUT_MS = 120_000;

describe('removing a view folder', () => {
  const removable = viewFolders().filter((view) => !SHARED_VIEWS.includes(view));

  it('concerns every view folder but the shared ones', () => {
    // Adapted with the personalisation lot: the dashboards, the preferences and the configuration screens are view folders too.
    // Adapted with the project views lot: the breakdown (outline), the overview widgets and the comments are view folders too.
    // Adapted with the budget lot: the dialogs of the budget (entry, spread, periods, currencies) are a view folder too.
    // Adapted with the variance lot: the derived multi-section report (view kind "report") is a view folder too.
    // Adapted with the adjustments and baseline versions lot: their windows (budget-adjust, budget-versions) are view folders too.
    expect(removable).toEqual(['agenda', 'budget', 'budget-adjust', 'budget-versions', 'checkpoints', 'comments', 'configuration', 'dashboard', 'gantt', 'matrix', 'outline', 'overview', 'planning', 'preferences', 'projects', 'settings', 'templates', 'variance', 'work']);
  });

  it.each(removable)('still type-checks and bundles without ui/views/%s, two lines of src/main.tsx aside', async (view) => {
    const built = await buildWithoutView(view);
    // The import of its register function and its entry in FEATURES: nothing else names the folder.
    expect(built.removedLines).toHaveLength(2);
    expect(built.removedLines[0]).toContain(`./ui/views/${view}/register`);
    expect(built.typecheck.output).toBe('');
    expect(built.typecheck.ok).toBe(true);
    expect(built.bundle).toEqual({ ok: true, output: '' });
  }, BUILD_TIMEOUT_MS);

  it('breaks the build when the folder is still named somewhere: the check is a real one', async () => {
    // The shared folder is imported by the other views: taking it out must be seen.
    const built = await buildWithoutView('records');
    expect(built.typecheck.ok).toBe(false);
    expect(built.typecheck.output).toContain("Cannot find module '../records/RecordList'");
    expect(built.bundle.ok).toBe(false);
  }, BUILD_TIMEOUT_MS);
});
