// The cells of the Tasks grid: one gesture of the grid (typing, paste, fill,
// clear, a mass change) may touch rows of several entities - items, the tasks
// of their checklist, a phase - and the dependencies typed by WBS code. They
// are all written as ONE gesture of the history; a cell that is refused is
// left out and named with its reason, the others are still written.
import type { GestureInfo, Refusal, Result } from '../../domain/model/records';
import { ok, refused } from '../../domain/model/records';
import { dependencyProblem, itemLinkField, linkedIds } from '../../domain/outline/deps';
import { outlineRefusal } from '../../domain/outline/messages';
import { fieldFor, isComputedCell, LINKS_COLUMN } from '../../domain/outline/rows';
import { contextOf } from '../work/context';
import { writeCells, type CellWrite } from '../records/cell-edits';
import { outlineModel, type OutlineServices } from './context';

export interface OutlineCell {
  /** The key of the row in the tree. */
  key: string;
  /** A column of the grid: a field of the work item, the tree column, or the dependencies column. */
  column: string;
  value: unknown;
}

export interface OutlineCellRefused {
  key: string;
  column: string;
  refusal: Refusal;
}

export interface OutlineCellReport {
  written: number;
  refusals: OutlineCellRefused[];
}

const columnLabel = (services: OutlineServices, entity: string, column: string): string =>
  services.store.entityDef(entity)?.fields.find((field) => field.key === column)?.label ?? column;

/** Writes the cells of one gesture of the grid, whatever the entities of their rows. */
export function writeOutlineCells(services: OutlineServices, projectId: string, cells: readonly OutlineCell[], gesture: GestureInfo): Result<OutlineCellReport> {
  const model = outlineModel(services, projectId);
  if (!model) return refused(outlineRefusal('OUTLINE_NONE'));
  const { ctx, options, outline, rollUps } = model;
  const refusals: OutlineCellRefused[] = [];
  const byEntity = new Map<string, (CellWrite & { key: string; column: string })[]>();
  const links: { key: string; id: string; ids: string[] }[] = [];
  const linkField = itemLinkField(ctx);
  for (const cell of cells) {
    const node = outline.byKey.get(cell.key);
    if (!node) continue;
    if (cell.column === LINKS_COLUMN) {
      if (node.kind !== 'item' || !linkField) {
        refusals.push({ key: cell.key, column: cell.column, refusal: outlineRefusal('OUTLINE_NO_FIELD', { column: services.i18n.t('outline.column.links'), title: node.title }) });
      } else links.push({ key: cell.key, id: node.id, ids: linkedIds(cell.value) });
      continue;
    }
    const field = fieldFor(ctx, node, cell.column);
    const label = columnLabel(services, ctx.options.item.entity, cell.column);
    if (!field) {
      refusals.push({ key: cell.key, column: cell.column, refusal: outlineRefusal('OUTLINE_NO_FIELD', { column: label, title: node.title }) });
    } else if (isComputedCell(ctx, options, node, rollUps.get(node.key), cell.column)) {
      refusals.push({ key: cell.key, column: cell.column, refusal: outlineRefusal('OUTLINE_COMPUTED', { column: label, title: node.title }) });
    } else {
      const list = byEntity.get(node.entity) ?? [];
      list.push({ id: node.id, field, value: cell.value, key: cell.key, column: cell.column });
      byEntity.set(node.entity, list);
    }
  }
  let written = 0;
  let failure: Refusal | undefined;
  // Several entities, several transactions: one gesture of the history all the same.
  services.store.group(gesture, () => {
    for (const [entity, list] of byEntity) {
      const result = writeCells(services.store, entity, list, gesture);
      if (!result.ok) { failure = result.refusal; return; }
      written += result.value.written;
      for (const refusal of result.value.refusals) {
        const cell = list.find((candidate) => candidate.id === refusal.id && candidate.field === refusal.field);
        if (cell) refusals.push({ key: cell.key, column: cell.column, refusal: refusal.refusal });
      }
    }
    // The links one after the other: each is checked against what the ones before it wrote (two rows pasted that wait for each other).
    for (const link of links) {
      const current = contextOf(services);
      const problem = current ? dependencyProblem(current, services.store.table(ctx.options.item.entity).get(link.id) ?? { id: link.id }, link.ids) : null;
      const result = problem ? refused(problem) : services.store.tryTx(gesture, (w) => { w.update(ctx.options.item.entity, link.id, { [linkField!]: link.ids }); });
      if (result.ok) written += 1;
      else refusals.push({ key: link.key, column: LINKS_COLUMN, refusal: result.refusal });
    }
  });
  return failure ? refused(failure) : ok({ written, refusals });
}

/** A mass change: the same value in one column of every selected row. Rows the column means nothing for are named. */
export function bulkEdit(
  services: OutlineServices, projectId: string, keys: readonly string[], column: string, value: unknown, gesture: GestureInfo,
): Result<OutlineCellReport> {
  if (keys.length === 0) return refused(outlineRefusal('OUTLINE_NOTHING'));
  if (column === '') return refused(outlineRefusal('OUTLINE_BULK_FIELD'));
  return writeOutlineCells(services, projectId, keys.map((key) => ({ key, column, value })), gesture);
}
