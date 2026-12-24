import { describe, expect, it } from 'vitest';
import { HOME, parseRoute, railEntry, routeHash, sameRoute, type Route } from '../../../src/ui/shell/routing';

describe('hash routes', () => {
  const routes: Route[] = [
    { page: 'projects' },
    { page: 'project', projectId: 'P001' },
    { page: 'project', projectId: 'P001', viewId: 'tasks' },
    { page: 'templates' },
    { page: 'templates', entity: 'phaseTemplate' },
    { page: 'settings' },
    { page: 'settings', section: 'records', entity: 'person' },
    { page: 'settings', section: 'restore' },
  ];

  it('reads back every route it writes', () => {
    for (const route of routes) expect(parseRoute(routeHash(route))).toEqual(route);
  });

  it('writes hashes only: a page opened from a file has no server to answer a path', () => {
    for (const route of routes) expect(routeHash(route).startsWith('#/')).toBe(true);
    expect(routeHash({ page: 'project', projectId: 'P001', viewId: 'tasks' })).toBe('#/projects/P001/tasks');
  });

  it('encodes ids that hold a slash, a space or an accent', () => {
    const route: Route = { page: 'project', projectId: 'A/B é#1', viewId: 'tasks' };
    expect(routeHash(route)).toBe('#/projects/A%2FB%20%C3%A9%231/tasks');
    expect(parseRoute(routeHash(route))).toEqual(route);
  });

  it('leads home from an empty, unknown or damaged hash', () => {
    for (const hash of ['', '#', '#/', '#/nowhere', '#/%E0%A4%A', 'projects']) {
      expect(parseRoute(hash).page).toBe(hash === 'projects' ? 'projects' : HOME.page);
    }
    // A damaged escape is kept as typed rather than thrown.
    expect(parseRoute('#/projects/%E0%A4%A')).toEqual({ page: 'project', projectId: '%E0%A4%A' });
    // A list of records without its entity is the settings index.
    expect(parseRoute('#/settings/records')).toEqual({ page: 'settings' });
  });

  it('ignores what follows a question mark', () => {
    expect(parseRoute('#/projects/P001/tasks?x=1')).toEqual({ page: 'project', projectId: 'P001', viewId: 'tasks' });
  });

  it('compares routes by what they show', () => {
    expect(sameRoute({ page: 'project', projectId: 'P1' }, { page: 'project', projectId: 'P1' })).toBe(true);
    expect(sameRoute({ page: 'project', projectId: 'P1' }, { page: 'project', projectId: 'P1', viewId: 'tasks' })).toBe(false);
  });

  it('lights the rail entry a route belongs to', () => {
    expect(railEntry({ page: 'project', projectId: 'P1' })).toBe('projects');
    expect(railEntry({ page: 'templates', entity: 'x' })).toBe('templates');
    expect(railEntry({ page: 'settings', section: 'restore' })).toBe('settings');
  });
});
