// Use case: write the cells a grid gesture changed (typing, paste of N
// cells, fill, clear, cut) in ONE transaction, hence one history entry
// (architecture § 8 bis B; R-SMX-60..62 without their caps). A cell the
// kernel refuses is left out and named with its reason; the others are still
// written — the report says which.
import { ok, refused, type GestureInfo, type Refusal, type Result } from '../../domain/model/records';
import { unknownEntity } from '../../domain/records/policy';
import type { Store } from '../ports/store';

export interface CellWrite {
  /** The record and the field to write. */
  id: string;
  field: string;
  value: unknown;
}

export interface CellRefused {
  id: string;
  field: string;
  refusal: Refusal;
}

export interface CellWriteReport {
  /** Cells written. */
  written: number;
  refusals: CellRefused[];
  /** The history entry of the gesture; absent when nothing was written. */
  gestureId?: string;
}

/** What the cells of a gesture change, record by record (the last value given to a cell wins). */
export function cellPatches(cells: readonly CellWrite[]): Map<string, Record<string, unknown>> {
  const patches = new Map<string, Record<string, unknown>>();
  for (const cell of cells) patches.set(cell.id, { ...patches.get(cell.id), [cell.field]: cell.value });
  return patches;
}

/**
 * Writes the cells in one gesture. Each refusal names its record (and its
 * field, when the kernel knows it): the gesture is tried again without that
 * cell, until what remains is accepted as a whole. Nothing is recorded in the
 * history when no cell remains.
 */
export function writeCells(store: Store, entity: string, cells: readonly CellWrite[], gesture?: GestureInfo): Result<CellWriteReport> {
  const def = store.entityDef(entity);
  if (!def) return refused(unknownEntity(entity));
  // The last value given to a cell wins: a block pasted twice over a cell writes it once.
  const byCell = new Map<string, CellWrite>();
  for (const cell of cells) byCell.set(`${cell.id}\u0001${cell.field}`, cell);
  let remaining = Array.from(byCell.values());
  const refusals: CellRefused[] = [];
  const label = gesture ?? { label: `Edit ${def.label}` };

  for (let attempt = 0; attempt <= byCell.size && remaining.length > 0; attempt++) {
    const patches = new Map<string, Record<string, unknown>>();
    for (const cell of remaining) patches.set(cell.id, { ...patches.get(cell.id), [cell.field]: cell.value });
    let current = '';
    const result = store.tryTx(label, (w) => {
      for (const [id, patch] of patches) {
        current = id;
        w.update(entity, id, patch);
      }
      return w.gesture.id;
    });
    if (result.ok) return ok({ written: remaining.length, refusals, gestureId: result.value });
    const refusal = result.refusal;
    const culprit = refusal.entity === entity && refusal.id && patches.has(refusal.id) ? refusal.id : current;
    if (!patches.has(culprit)) {
      // The refusal is not about one record (read-only workspace): nothing can be written.
      for (const cell of remaining) refusals.push({ id: cell.id, field: cell.field, refusal });
      remaining = [];
      break;
    }
    // The field when the kernel names one of those written; else every cell of the record.
    const field = refusal.field !== undefined && refusal.field in patches.get(culprit)! ? refusal.field : undefined;
    const out = (cell: CellWrite): boolean => cell.id === culprit && (field === undefined || cell.field === field);
    for (const cell of remaining) if (out(cell)) refusals.push({ id: cell.id, field: cell.field, refusal });
    remaining = remaining.filter((cell) => !out(cell));
  }
  return ok({ written: 0, refusals });
}
