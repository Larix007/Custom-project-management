import { describe, expect, it } from 'vitest';
import type { ViewDef } from '../../../src/domain/model/schema';
import { DEFAULT_TEMPLATE_COMMAND, favouriteCount, favouriteIds, portfolioColumns, portfolioView, readPortfolioOptions } from '../../../src/domain/projects/portfolio';
import { GENERIC_PACK } from '../../../src/packs/generic';
import trackerPack from '../../../src/packs/tracker';

describe('the portfolio: the list of the projects', () => {
  it('takes its columns from the view of the pack that lists the projects themselves (scope "workspace")', () => {
    const views: ViewDef[] = [
      { id: 'tasks', label: 'Tasks', kind: 'grid', scope: 'project', entity: 'project', columns: [{ field: 'x' }] },
      { id: 'late', label: 'Late', kind: 'grid', scope: 'workspace', entity: 'project', order: 5, columns: [{ field: 'b' }] },
      { id: 'all', label: 'All', kind: 'grid', scope: 'workspace', entity: 'project', order: 1, columns: [{ field: 'a' }] },
      { id: 'people', label: 'People', kind: 'grid', scope: 'workspace', entity: 'person', columns: [{ field: 'p' }] },
    ];
    expect(portfolioView(views, 'project')?.id).toBe('all');
    expect(portfolioColumns(views, 'project')).toEqual([{ field: 'a' }]);
    // Without such a view every field of the entity is offered.
    expect(portfolioColumns(views.slice(0, 1), 'project')).toBeUndefined();
  });

  it('the default pack names the columns of its portfolio, all of them fields of the project; the Tracker keeps every field', () => {
    const columns = portfolioColumns(GENERIC_PACK.views, 'project')!;
    const fields = GENERIC_PACK.entities.find((entity) => entity.key === 'project')!.fields.map((field) => field.key);
    expect(columns.map((column) => column.field)).toEqual(['name', 'code', 'status', 'owner', 'start', 'end', 'budget', 'description']);
    for (const column of columns) expect(fields).toContain(column.field);
    expect(portfolioColumns(trackerPack.views, 'project')).toBeUndefined();
  });

  it('knows the projects a user marked, among his other favourites', () => {
    const favourites = [{ entity: 'project', id: 'P001', pinned: false }, { entity: 'workItem', id: 'T0001', pinned: false }, { entity: 'project', id: 'P003', pinned: true }];
    const ids = favouriteIds(favourites, 'project');
    expect([...ids]).toEqual(['P001', 'P003']);
    expect(favouriteCount([{ id: 'P001' }, { id: 'P002' }, { id: 'P003' }] as never, ids)).toBe(2);
  });

  it('reads which command creates a project from a model, and where the models are kept', () => {
    expect(readPortfolioOptions(undefined)).toEqual({ templateCommand: DEFAULT_TEMPLATE_COMMAND, templatePage: undefined });
    expect(readPortfolioOptions({ templateCommand: 'x.create', templatePage: 'templates' })).toEqual({ templateCommand: 'x.create', templatePage: 'templates' });
    expect(readPortfolioOptions(GENERIC_PACK.features?.portfolio)).toMatchObject({ templatePage: 'templates' });
  });
});
