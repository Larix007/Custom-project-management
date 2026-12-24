// The gestures of the breakdown: indent, outdent, move, add a row in place.
// Each one reads the tree, asks the pure rules for the fields to write and
// writes them in ONE transaction - one history entry, undone as a whole. The
// rules of the work engine run on every record written, as for any writer.
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import { newRow, titleIsEnough } from '../../domain/outline/creation';
import { outlineRefusal } from '../../domain/outline/messages';
import { planIndent, planMove, planOutdent, planStep, type DropPosition, type RecordPatch } from '../../domain/outline/moves';
import { nodeKey } from '../../domain/outline/tree';
import { outlineModel, type OutlineServices } from './context';

export const OUTLINE_COMMANDS = { indent: 'outline.indent', outdent: 'outline.outdent', move: 'outline.move', add: 'outline.add' } as const;

function write(services: OutlineServices, plan: Result<RecordPatch[]>, gesture: GestureInfo): Result<number> {
  if (!plan.ok) return plan;
  if (plan.value.length === 0) return ok(0);
  return services.store.tryTx(gesture, (w) => {
    for (const { entity, id, patch } of plan.value) w.update(entity, id, patch);
    return plan.value.length;
  });
}

const none = (): Result<never> => refused(outlineRefusal('OUTLINE_NONE'));

/** Tab: the rows become the last children of the row above them. Returns the number of records written. */
export function indentRows(services: OutlineServices, projectId: string, keys: readonly string[], gesture: GestureInfo): Result<number> {
  const model = outlineModel(services, projectId);
  return model ? write(services, planIndent(model.ctx, model.options, model.outline, keys), { command: OUTLINE_COMMANDS.indent, coalesce: false, ...gesture }) : none();
}

/** Shift+Tab: the rows become the next siblings of their parent. */
export function outdentRows(services: OutlineServices, projectId: string, keys: readonly string[], gesture: GestureInfo): Result<number> {
  const model = outlineModel(services, projectId);
  return model ? write(services, planOutdent(model.ctx, model.options, model.outline, keys), { command: OUTLINE_COMMANDS.outdent, coalesce: false, ...gesture }) : none();
}

/** A drag: the rows are dropped before, after or inside another row. */
export function moveRows(
  services: OutlineServices, projectId: string, keys: readonly string[], targetKey: string, position: DropPosition, gesture: GestureInfo,
): Result<number> {
  const model = outlineModel(services, projectId);
  return model ? write(services, planMove(model.ctx, model.options, model.outline, keys, targetKey, position), { command: OUTLINE_COMMANDS.move, coalesce: false, ...gesture }) : none();
}

/** One place up or down among its siblings. */
export function stepRow(services: OutlineServices, projectId: string, key: string, delta: -1 | 1, gesture: GestureInfo): Result<number> {
  const model = outlineModel(services, projectId);
  return model ? write(services, planStep(model.ctx, model.options, model.outline, key, delta), { command: OUTLINE_COMMANDS.move, coalesce: false, ...gesture }) : none();
}

export interface AddedRow {
  /** The row created; absent when a form must ask for what a title does not say. */
  created?: { entity: string; id: string; key: string };
  /** What the form starts with, and the fields it need not show. */
  form?: { entity: string; values: Record<string, unknown>; hidden: string[] };
}

/**
 * Adds a row titled `title` under a node (the project when absent), after the row `afterKey` when
 * given. When the entity needs more than a title (a type), nothing is written: the form is asked for.
 */
export function addRow(
  services: OutlineServices, projectId: string, title: string, where: { parentKey?: string; afterKey?: string }, gesture: GestureInfo,
): Result<AddedRow> {
  const model = outlineModel(services, projectId);
  if (!model) return none();
  const parent = where.parentKey ? model.outline.byKey.get(where.parentKey) : model.outline.root;
  if (!parent) return refused(outlineRefusal('OUTLINE_TARGET'));
  const row = newRow(model.ctx, model.options, parent, title, where.afterKey ? model.outline.byKey.get(where.afterKey) : undefined);
  if (!row.ok) return row;
  const { entity, values, shifts } = row.value;
  const titleField = entity === model.ctx.options.item.entity ? model.ctx.options.item.fields.title : model.ctx.options.subItems?.fields.title;
  // Without a title, or when the entity needs more than one (a type), the form asks for the rest.
  if (title.trim() === '' || !titleIsEnough(model.ctx, entity, values)) {
    if (titleField && title.trim() === '') delete values[titleField];
    return ok({ form: { entity, values, hidden: Object.keys(values).filter((field) => field !== titleField) } });
  }
  const created = services.store.tryTx({ command: OUTLINE_COMMANDS.add, coalesce: false, ...gesture }, (w) => {
    for (const shift of shifts) w.update(shift.entity, shift.id, shift.patch);
    return w.insert(entity, values).id;
  });
  if (!created.ok) return created;
  const kind = entity === model.ctx.options.item.entity ? 'item' : 'subItem';
  return ok({ created: { entity, id: created.value, key: nodeKey(kind, entity, created.value) } });
}
