import { describe, expect, it } from 'vitest';
import { HOME, homeRoute, parseRoute, railEntry, routeHash, sameRoute, type Route } from '../../../src/ui/shell/routing';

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
    { page: 'dev', tool: 'grid' },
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

describe('the pages of the personalisation', () => {
  it('gives the dashboard, the preferences and the configuration their own addresses', () => {
    const routes: Route[] = [
      { page: 'dashboard' },
      { page: 'preferences' },
      { page: 'preferences', section: 'shortcuts' },
      { page: 'configuration' },
      { page: 'configuration', section: 'fields' },
      { page: 'configuration', section: 'lists', item: 'STATUS' },
    ];
    for (const route of routes) expect(parseRoute(routeHash(route))).toEqual(route);
    expect(routeHash({ page: 'configuration', section: 'lists', item: 'STATUS' })).toBe('#/configuration/lists/STATUS');
    // An item without its section means nothing: the address is the page.
    expect(routeHash({ page: 'configuration', item: 'STATUS' })).toBe('#/configuration');
  });

  it('lights the rail entry they belong to', () => {
    expect(railEntry({ page: 'dashboard' })).toBe('dashboard');
    expect(railEntry({ page: 'preferences', section: 'profile' })).toBe('settings');
    expect(railEntry({ page: 'configuration' })).toBe('settings');
  });

  it('opens the application on the home page the user chose', () => {
    const all = (): boolean => true;
    expect(homeRoute('projects', null, all)).toEqual(HOME);
    expect(homeRoute('dashboard', null, all)).toEqual({ page: 'dashboard' });
    expect(homeRoute('templates', null, all)).toEqual({ page: 'templates' });
    // "Where I was": the address the device kept, when there is one.
    expect(homeRoute('last', '#/projects/P1/tasks', all)).toEqual({ page: 'project', projectId: 'P1', viewId: 'tasks' });
    expect(homeRoute('last', null, all)).toEqual(HOME);
    expect(homeRoute('last', '#/dev/grid', all)).toEqual(HOME);
    // A page whose feature was taken out of the build is not a home: the projects are.
    expect(homeRoute('dashboard', null, (page) => page !== 'dashboard')).toEqual(HOME);
    expect(homeRoute('anything', null, all)).toEqual(HOME);
  });
});

describe('the workbench of the grid', () => {
  it('has its own address, outside the navigation', () => {
    expect(routeHash({ page: 'dev', tool: 'grid' })).toBe('#/dev/grid');
    expect(parseRoute('#/dev/grid')).toEqual({ page: 'dev', tool: 'grid' });
    // Nothing else lives under /dev: an unknown tool leads home.
    expect(parseRoute('#/dev/other').page).toBe(HOME.page);
    expect(parseRoute('#/dev').page).toBe(HOME.page);
  });
});
