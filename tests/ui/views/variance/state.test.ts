// Where "Back" of the variance report returns (F-VAR-15, "Back to Budget"):
// the view of the project its reader came from, else the one the pack names.
import { describe, expect, it } from 'vitest';
import type { ViewDef } from '../../../../src/domain/model/schema';
import type { App } from '../../../../src/ui/shell/app-model';
import type { Route } from '../../../../src/ui/shell/routing';
import { originOf, reportView, trackOrigin } from '../../../../src/ui/views/variance/state';

const VIEWS: ViewDef[] = [
  { id: 'schedule', label: 'PN Level Schedule', kind: 'matrix', scope: 'project' },
  { id: 'budget', label: 'Budget', kind: 'pivot', scope: 'project' },
  { id: 'budgetVariance', label: 'Budget Variance', kind: 'report', scope: 'project' },
];

function fakeApp(): { app: App; go(route: Route): void } {
  let route: Route = { page: 'projects' };
  const listeners = new Set<() => void>();
  const app = {
    ui: { get: () => ({ route }), subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } },
    projectViews: () => VIEWS, allProjectViews: () => VIEWS,
  } as unknown as App;
  return { app, go: (next) => { route = next; for (const listener of listeners) listener(); } };
}

describe('the way back of the report (F-VAR-15)', () => {
  it('F-VAR-15 without a view visited before, Back goes to the view the pack names; never to a report', () => {
    const { app } = fakeApp();
    trackOrigin(app);
    expect(reportView(app)).toBe('budgetVariance');
    expect(originOf(app, 'p1', 'budget')).toEqual({ id: 'budget', label: 'Budget' });
    expect(originOf(app, 'p1', undefined)).toBeUndefined();
    expect(originOf(app, 'p1', 'budgetVariance')).toBeUndefined();
  });

  it('F-VAR-15 Back returns to the view of this project the reader was on before the report', () => {
    const { app, go } = fakeApp();
    trackOrigin(app);
    go({ page: 'project', projectId: 'p2' });
    go({ page: 'project', projectId: 'p2', viewId: 'budgetVariance' });
    // The first view of the project is the one shown when the route names none.
    expect(originOf(app, 'p2', 'budget')).toEqual({ id: 'schedule', label: 'PN Level Schedule' });
    go({ page: 'project', projectId: 'p2', viewId: 'budget' });
    go({ page: 'project', projectId: 'p2', viewId: 'budgetVariance' });
    expect(originOf(app, 'p2', undefined)).toEqual({ id: 'budget', label: 'Budget' });
    // Each project keeps its own.
    expect(originOf(app, 'p3', undefined)).toBeUndefined();
  });
});
