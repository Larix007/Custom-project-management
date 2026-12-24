// Hash-based routes: they work from a file:// page, where no server can
// answer a path. Pure: reading and writing the hash is the shell's job.

export type Route =
  /** The list of projects. */
  | { page: 'projects' }
  /** A project, on one of its views (the first one when absent). */
  | { page: 'project'; projectId: string; viewId?: string }
  /** The templates: the list of one reference entity, or their index. */
  | { page: 'templates'; entity?: string }
  /** Settings: the index, the list of one entity, or "Restore Deleted". */
  | { page: 'settings'; section?: 'records' | 'restore'; entity?: string }
  /** The home dashboard of the user. */
  | { page: 'dashboard' }
  /** The preferences of the user, on one of their sections. */
  | { page: 'preferences'; section?: string }
  /** The configuration of the workspace: a section, and what is edited in it (an entity, a list). */
  | { page: 'configuration'; section?: string; item?: string }
  /** The referentials of the workspace: the list of one reference entity (the first one when absent). */
  | { page: 'referentials'; entity?: string }
  /** A workbench of the developers, reached by its address only: the grid on generated data (#/dev/grid). */
  | { page: 'dev'; tool: 'grid' };

export const HOME: Route = { page: 'projects' };

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The route a hash names; an unknown or damaged hash leads home. */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, '').split('?')[0]!.split('/').filter((part) => part.length > 0).map(decode);
  const [head, second, third] = parts;
  switch (head) {
    case 'projects':
      if (second === undefined) return HOME;
      return third === undefined ? { page: 'project', projectId: second } : { page: 'project', projectId: second, viewId: third };
    case 'templates':
      return second === undefined ? { page: 'templates' } : { page: 'templates', entity: second };
    case 'settings':
      if (second === 'restore') return { page: 'settings', section: 'restore' };
      if (second === 'records' && third !== undefined) return { page: 'settings', section: 'records', entity: third };
      return { page: 'settings' };
    case 'dashboard':
      return { page: 'dashboard' };
    case 'preferences':
      return second === undefined ? { page: 'preferences' } : { page: 'preferences', section: second };
    case 'configuration':
      if (second === undefined) return { page: 'configuration' };
      return third === undefined ? { page: 'configuration', section: second } : { page: 'configuration', section: second, item: third };
    case 'referentials':
      return second === undefined ? { page: 'referentials' } : { page: 'referentials', entity: second };
    case 'dev':
      return second === 'grid' ? { page: 'dev', tool: 'grid' } : HOME;
    default:
      return HOME;
  }
}

/** The hash of a route, each part encoded. */
export function routeHash(route: Route): string {
  const path = (...parts: string[]): string => `#/${parts.map(encodeURIComponent).join('/')}`;
  switch (route.page) {
    case 'projects':
      return path('projects');
    case 'project':
      return route.viewId ? path('projects', route.projectId, route.viewId) : path('projects', route.projectId);
    case 'templates':
      return route.entity ? path('templates', route.entity) : path('templates');
    case 'settings':
      if (route.section === 'restore') return path('settings', 'restore');
      if (route.section === 'records' && route.entity) return path('settings', 'records', route.entity);
      return path('settings');
    case 'dashboard':
      return path('dashboard');
    case 'preferences':
      return route.section ? path('preferences', route.section) : path('preferences');
    case 'configuration':
      if (route.section && route.item) return path('configuration', route.section, route.item);
      return route.section ? path('configuration', route.section) : path('configuration');
    case 'referentials':
      return route.entity ? path('referentials', route.entity) : path('referentials');
    case 'dev':
      return path('dev', route.tool);
  }
}

export function sameRoute(a: Route, b: Route): boolean {
  return routeHash(a) === routeHash(b);
}

/** The entry of the rail a route belongs to. */
export function railEntry(route: Route): 'projects' | 'dashboard' | 'templates' | 'settings' {
  if (route.page === 'dev' || route.page === 'preferences' || route.page === 'configuration' || route.page === 'referentials') return 'settings';
  return route.page === 'project' || route.page === 'projects' ? 'projects' : route.page;
}

/** The page a user opens the application on (a preference); `last` is the address he left, kept by the device. */
export function homeRoute(home: string, last: string | null, has: (page: string) => boolean): Route {
  if (home === 'last' && last) {
    const route = parseRoute(last);
    return route.page === 'dev' ? HOME : route;
  }
  if ((home === 'dashboard' || home === 'templates') && has(home)) return { page: home };
  return HOME;
}
