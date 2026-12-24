// The notes of the preview of a calculation (port of Dom_CpmAnchors:
// OrphanNotes, NotCountedNotes, EndsNotes). Pure.
import { fromSerial } from '../util/dates';
import { firstNodes } from './coupling';
import type { Net, PlanLine } from './lines';
import { msg, sameMessage, type PlanMessage } from './messages';

export const isoOf = (serial: number): string => (serial > 0 ? fromSerial(Math.floor(serial)) ?? '' : '');

/** R-PLN-16: the open items dated from F, then, once per type, the open item without predecessor that leads to F. */
export function orphanNotes(
  lines: readonly PlanLine[], nets: readonly Net[], names: readonly string[], counted: readonly boolean[], inherited: readonly number[],
  orphanDates: readonly number[], notes: PlanMessage[], skipOpen = -1,
): void {
  const { firstOf, firstFrom, blocked } = firstNodes(lines, nets, skipOpen);
  let count = 0;
  lines.forEach((_, index) => { if (counted[index]) count += inherited[index]!; });
  if (count > 0) {
    notes.push(firstOf[0]! >= 0 && firstFrom[0] === 0 ? msg('NOTE_ORPHANS', { count, first: names[firstOf[0]!]! }) : msg('NOTE_ORPHANS_LINE', { count }));
  }
  lines.forEach((line, index) => {
    if (!counted[index] || !(orphanDates[index]! > 0)) return;
    const preds = nets[line.net]!.preds;
    for (let node = 0; node < line.open.length; node++) {
      if (!line.open[node] || node === firstOf[index] || !blocked[index]?.[node] || preds[node]!.length > 0) continue;
      const note = msg('NOTE_ORPHAN_BLOCKED', { type: names[node]!, first: names[firstOf[index]!]! });
      if (!notes.some((other) => sameMessage(other, note))) notes.push(note);
    }
  });
}

/** R-PLN-22: a line below whose open item of a type that precedes an open upper step has no date: not counted in the latest of that type. */
export function notCountedNotes(
  lines: readonly PlanLine[], nets: readonly Net[], names: readonly string[], problems: readonly (PlanMessage | null)[], plans: readonly (readonly number[])[],
  notes: PlanMessage[],
): void {
  if (lines.length === 0) return;
  const n = names.length;
  const openUpper = lines[0]!.open;
  const net = nets[lines[0]!.net]!;
  const leads = new Array<boolean>(n).fill(false);
  for (let position = net.order.length - 1; position >= 0; position--) {
    const node = net.order[position]!;
    for (const next of net.succs[node]!) if (openUpper[next] || leads[next]) leads[node] = true;
  }
  lines.forEach((line, index) => {
    if (index === 0 || problems[index]) return;
    for (let node = 0; node < n; node++) {
      if (line.open[node] && plans[index]![node] === 0 && line.stored[node] === 0 && leads[node] && !openUpper[node]) {
        notes.push(msg('NOTE_NOT_COUNTED', { type: names[node]!, line: line.label }));
      }
    }
  });
}

export interface EndsInput {
  counted: readonly boolean[];
  kept: readonly number[];
  undated: readonly number[];
  plans: readonly (readonly number[])[];
  today: number;
  wantLast: boolean;
  unreached: boolean;
  lastDate: number;
  reachedEnd: number;
}

/** R-PLN-14, R-PLN-15: starts that kept their date, items left undated; From Last: the last date out of reach, dates before today. */
export function endsNotes(input: EndsInput, notes: PlanMessage[]): void {
  let kept = 0;
  let undated = 0;
  let early = 0;
  input.counted.forEach((counted, index) => {
    if (!counted) return;
    kept += input.kept[index]!;
    undated += input.undated[index]!;
    for (const date of input.plans[index]!) if (date > 0 && date < input.today) early++;
  });
  if (kept > 0) notes.push(msg('NOTE_KEPT_OWN', { count: kept }));
  if (undated > 0) notes.push(msg('NOTE_UNDATED', { count: undated }));
  if (!input.wantLast) return;
  if (input.unreached) notes.push(msg('NOTE_UNREACHED', { date: isoOf(input.lastDate), end: isoOf(input.reachedEnd) }));
  if (early > 0) notes.push(msg('NOTE_EARLY', { count: early }));
}
