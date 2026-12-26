// The questions asked before a gesture writes records (R-BUD-87: a closed order that goes back to an open
// status), the same whatever the screen: the form asks them before its save, a list before it writes the
// cells typed or pasted. A No leaves that record as it was; the other records of the gesture are written,
// in ONE history entry (architecture § 8 bis B and C: one rule for form, grid and paste).
import { writeQuestionsFor, writeTakeoverFor, type PendingWrite, type WriteAsk } from '../../../application/plugins/plugins';
import { cellPatches, writeCells, type CellWrite, type CellWriteReport } from '../../../application/records/cell-edits';
import type { GestureInfo, Result } from '../../../domain/model/records';
import type { App } from '../../shell/app-model';

/** What the asking needs of the running interface. */
export type AskingHost = Pick<App, 'plugins' | 'ws' | 'notifier'>;

/** The questions the features ask before these records are written. */
export function writeAsks(app: AskingHost, entity: string, writes: readonly PendingWrite[]): WriteAsk[] {
  return writeQuestionsFor(app.plugins, app as App, entity, writes);
}

/** The questions the cells of ONE grid gesture raise, record by record. */
export function cellAsks(app: AskingHost, entity: string, cells: readonly CellWrite[]): WriteAsk[] {
  const table = app.ws.store.table(entity);
  return writeAsks(app, entity, Array.from(cellPatches(cells), ([id, values]) => ({ id, before: table.get(id), values })));
}

/** R-CFG-23: the save of this record a feature takes over (it asks more than a Yes), if any. */
export function writeTakeover(app: AskingHost, entity: string, write: PendingWrite, whole: boolean): (() => Promise<boolean>) | undefined {
  return writeTakeoverFor(app.plugins, app as App, entity, write, whole);
}

/** The cells of ONE grid gesture parted: the records a feature saves itself, each with its cells, and the cells written as usual. */
export function takenCells(app: AskingHost, entity: string, cells: readonly CellWrite[]): { saves: (() => Promise<boolean>)[]; rest: CellWrite[] } {
  const table = app.ws.store.table(entity);
  const taken = new Set<string>();
  const saves: (() => Promise<boolean>)[] = [];
  for (const [id, values] of cellPatches(cells)) {
    const save = writeTakeover(app, entity, { id, before: table.get(id), values }, false);
    if (save) { saves.push(save); taken.add(id); }
  }
  return { saves, rest: cells.filter((cell) => !taken.has(cell.id)) };
}

/** Asks the questions in order (answered No by default); returns the records whose writing was declined. */
export async function declinedRecords(app: AskingHost, asks: readonly WriteAsk[], title: string): Promise<Set<string | undefined>> {
  const declined = new Set<string | undefined>();
  for (const ask of asks) {
    // A record already declined is not asked about again.
    if (declined.has(ask.id)) continue;
    if (!await app.notifier.confirm(ask.question, { title })) declined.add(ask.id);
  }
  return declined;
}

export interface AskedCellReport extends CellWriteReport {
  /** Cells left unwritten because the question about their record was answered No. */
  declined: number;
}

/**
 * Writes the cells of a grid gesture once its questions are answered: the records answered No are left
 * out, the others are written in one gesture; nothing is written (and nothing enters the history) when
 * every record was declined.
 */
export async function writeAskedCells(app: AskingHost, entity: string, cells: readonly CellWrite[], asks: readonly WriteAsk[], gesture: GestureInfo, title: string): Promise<Result<AskedCellReport>> {
  const declined = await declinedRecords(app, asks, title);
  const kept = cells.filter((cell) => !declined.has(cell.id));
  const left = cells.length - kept.length;
  if (kept.length === 0) return { ok: true, value: { written: 0, refusals: [], declined: left } };
  const result = writeCells(app.ws.store, entity, kept, gesture);
  return result.ok ? { ok: true, value: { ...result.value, declined: left } } : result;
}
