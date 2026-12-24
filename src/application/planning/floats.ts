// Float and critical path as queries (F-PLN-08, R-PLN-24): for the open,
// dated items of a line, how many days each may slip before it pushes an
// item that follows it; an item without float is critical. Read on the same
// networks as the calculation (own predecessors included).
import { computeFloats, isCritical } from '../../domain/planning/floats';
import { flags, zeros } from '../../domain/planning/lines';
import { nodesOf, readDate, readLine, type PlanBook, type ProjectGroup } from '../../domain/planning/reading';
import { bookOf, type PlanningServices } from './context';

/** The floats of the items of a project, by item id (an item whose float cannot be read is absent). */
export function floatsOfProject(book: PlanBook, project: ProjectGroup, out: Map<string, number> = new Map()): Map<string, number> {
  const set = nodesOf(book, project);
  if (set.problem) return out;
  const n = set.codes.length;
  for (const group of project.lines) {
    const read = readLine(book, project, group);
    // Two open items of one type, or own links in a loop: no float on that line.
    if (read.line.problem) continue;
    const present = flags(n);
    const dates = zeros(n);
    for (let node = 0; node < n; node++) {
      const item = read.rows[node];
      const date = item && read.line.open[node] ? readDate(book, item, false) : 0;
      if (date > 0) { present[node] = true; dates[node] = date; }
    }
    const floats = computeFloats(set.nets[read.line.net]!, present, dates, read.line.duration, book.calendar);
    for (let node = 0; node < n; node++) if (present[node] && floats.hasFloat[node]) out.set(read.rows[node]!.id, floats.float[node]!);
  }
  return out;
}

/** R-PLN-24: the float in days of every open dated item of a project (of every project when none is given). */
export function itemFloats(services: PlanningServices, projectId?: string): Map<string, number> {
  const book = bookOf(services);
  const out = new Map<string, number>();
  if (!book) return out;
  for (const project of book.projects.values()) if (projectId === undefined || project.id === projectId) floatsOfProject(book, project, out);
  return out;
}

/** C-PLN-15: the critical items: those whose float is at most the threshold of the pack (0 day as delivered). */
export function criticalItems(services: PlanningServices, projectId?: string): Set<string> {
  const book = bookOf(services);
  const out = new Set<string>();
  if (!book) return out;
  for (const [id, float] of itemFloats(services, projectId)) if (isCritical(true, float, book.options.criticalFloat)) out.add(id);
  return out;
}
