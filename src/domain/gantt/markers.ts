// The milestone marks of a Gantt chart, pure (port of Gnt_Gates and of the state
// rule of Dom_Gates, R-PLN-49, C-PLN-40): each milestone of the template of a
// project is dated by the latest end of the items of its closing type, in the
// scope of the row it is placed on; its state gives its colour; a required
// type without an item in the scope frames it "missing". A pack without
// templates places dated gates (records with a date) on the row of their project.

export type MarkerState = 'done' | 'late' | 'soon' | 'open' | 'undated' | 'nomilestone';
export const MARKER_STATES: readonly MarkerState[] = ['done', 'late', 'soon', 'open', 'undated', 'nomilestone'];

export interface Marker {
  /** The row the mark is placed on. */
  rowId: string;
  id: string;
  name: string;
  day: number;
  state: MarkerState;
  /** A required type has no item in the scope (or is unknown): framed. */
  missing: boolean;
}

/** The state of a milestone (Dom_Gates.StateOf); `soonDays` is configuration (28 days in the Tracker). */
export function markerState(hasClosing: boolean, closed: boolean, hasDate: boolean, day: number, today: number, soonDays: number): MarkerState {
  const day0 = Math.floor(today);
  if (!hasClosing) return 'nomilestone';
  if (closed) return 'done';
  if (!hasDate) return 'undated';
  if (Math.floor(day) < day0) return 'late';
  return Math.floor(day) - day0 <= soonDays ? 'soon' : 'open';
}

/** Reads a state written in words ("Due Soon", "No Closing Activity", "no_milestone"); undefined when it is not one. */
export function markerStateKey(text: string): MarkerState | undefined {
  let key = text.trim().replace(/[\s_-]/g, '').toLowerCase();
  if (key === 'duesoon') key = 'soon';
  if (key === 'noclosingactivity') key = 'nomilestone';
  return (MARKER_STATES as readonly string[]).includes(key) ? (key as MarkerState) : undefined;
}

/** C-PLN-40: which mark shows when several share a place: late, soon, open, done, then the others. */
export function markerSeverity(state: MarkerState | undefined): number {
  return state === 'late' ? 5 : state === 'soon' ? 4 : state === 'open' ? 3 : state === 'done' ? 2 : 1;
}

/** The marks of a row, the most severe last (drawn above the others). */
export const bySeverity = (marks: readonly Marker[]): Marker[] => marks.slice().sort((a, b) => markerSeverity(a.state) - markerSeverity(b.state) || a.day - b.day);

export interface MilestoneDef {
  id: string;
  name: string;
  /** Read on the steps of the project (true) or on the items of each line below (false). */
  atRoot: boolean;
  /** The code of the type whose items date and close the milestone; "" when it does not read. */
  closingType: string;
  /** The codes of the types the milestone requires. */
  required: string[];
}

/** What a milestone reads of an item: its type, whether it is closed, its end (completion date once closed, else forecast; 0 = none). */
export interface ScopeItem { type: string; closed: boolean; end: number }

const code = (text: string): string => text.trim().toUpperCase();

/** R-PLN-49: the required codes of a milestone, written with ";" or ",". */
export const requiredCodes = (text: string): string[] => text.split(/[;,]/).map(code).filter((part) => part !== '');

/**
 * R-PLN-49: the marks of one row from the milestones of its template: a milestone is placed when an item of its
 * closing type is dated in the scope (every item counts, closed or not, shown or not); `knownTypes` are the codes
 * of the catalogue (a required code that is not one is missing).
 */
export function templateMarkers(
  rowId: string, atRoot: boolean, milestones: readonly MilestoneDef[], scope: readonly ScopeItem[], knownTypes: ReadonlySet<string>, today: number, soonDays: number,
): Marker[] {
  const seen = new Map<string, { day: number; dated: boolean; open: boolean }>();
  for (const item of scope) {
    const type = code(item.type);
    if (type === '') continue;
    const entry = seen.get(type) ?? { day: 0, dated: false, open: false };
    if (item.end > 0) {
      if (item.end > entry.day) entry.day = item.end;
      entry.dated = true;
    }
    if (!item.closed) entry.open = true;
    seen.set(type, entry);
  }
  const out: Marker[] = [];
  for (const milestone of milestones) {
    const closing = code(milestone.closingType);
    if (milestone.atRoot !== atRoot || closing === '' || !knownTypes.has(closing)) continue;
    const entry = seen.get(closing);
    if (!entry || !entry.dated) continue;
    const missing = milestone.required.some((required) => !knownTypes.has(code(required)) || !seen.has(code(required)));
    out.push({ rowId, id: milestone.id, name: milestone.name, day: entry.day, state: markerState(true, !entry.open, true, entry.day, today, soonDays), missing });
  }
  return out;
}

/** A dated gate of a project (a pack without templates): a record with a date and, maybe, a status that closes it. */
export interface DatedGate { id: string; name: string; day: number; closed: boolean }

/** The marks of dated gates on the row of their project; a gate without a date is not placed. */
export function gateMarkers(rowId: string, gates: readonly DatedGate[], today: number, soonDays: number): Marker[] {
  return gates.filter((gate) => gate.day > 0)
    .map((gate) => ({ rowId, id: gate.id, name: gate.name, day: gate.day, state: markerState(true, gate.closed, true, gate.day, today, soonDays), missing: false }));
}
