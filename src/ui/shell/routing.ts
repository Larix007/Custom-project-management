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
  | { page: 'settings'; section?: 'records' | 'restore'; entity?: string };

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
  }
}

export function sameRoute(a: Route, b: Route): boolean {
  return routeHash(a) === routeHash(b);
}

/** The entry of the rail a route belongs to. */
export function railEntry(route: Route): 'projects' | 'templates' | 'settings' {
  return route.page === 'project' || route.page === 'projects' ? 'projects' : route.page;
}
