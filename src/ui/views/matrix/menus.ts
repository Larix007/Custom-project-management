// The rows of the pure menu rules (domain/matrix/menus) as lines of a menu:
// labelled in the user's language with the nouns of the pack, greyed with
// their reason (R-SMX-85..88).
import type { MenuItem } from '../../../application/commands';
import type { MatrixTarget } from '../../../application/matrix/edits';
import type { MatrixModel } from '../../../application/matrix/model';
import { cellMenuRows, headerMenuRows, type CellFacts, type HeaderFacts, type MenuRow } from '../../../domain/matrix/menus';
import { sheetMenu } from '../../../domain/matrix/options';
import { statusContext } from '../../../domain/work/model';
import { isClosed } from '../../../domain/work/status';
import type { App } from '../../shell/app-model';
import { TOTAL_ID } from './columns';

export const MX = 'mx:';

export interface Nouns { item: string; subItem: string; line: string }

export function nounsOf(model: MatrixModel): Nouns {
  const { work, level } = model.ctx;
  const label = (entity: string | undefined, fallback: string): string => (entity ? work.reader.entityDef(entity)?.label : undefined) ?? fallback;
  return { item: label(work.options.item.entity, 'item'), subItem: label(work.options.subItems?.entity, 'sub-item'), line: label(level.entity, 'line') };
}

function lines(app: App, prefix: 'matrix.header' | 'matrix.cell', rows: readonly MenuRow[], nouns: Nouns, argLabel: (arg: string) => string): MenuItem[] {
  const out: MenuItem[] = [];
  for (const row of rows) {
    if (row.group && out.length > 0) out.push({ kind: 'separator' });
    out.push({
      kind: 'command', id: `${MX}${row.action}${row.arg !== undefined ? `:${row.arg}` : ''}`,
      label: app.t(`${prefix}.${row.action}`, { ...nouns, stage: row.arg !== undefined ? argLabel(row.arg) : '' }),
      enabled: row.enabled, reason: row.reason ? app.t(`matrix.reason.${row.reason}`) : undefined,
    });
  }
  return out;
}

export function cellFacts(model: MatrixModel, target: MatrixTarget | undefined, readOnly: boolean): CellFacts {
  if (!target || target.kind === 'fixed') return { kind: 'fixed', hasItem: false, hasSubItem: false, readOnly };
  if (target.kind === 'total') return { kind: 'total', hasItem: false, hasSubItem: false, readOnly };
  const item = model.item(target.rowId, target.typeId);
  const hasItem = item !== undefined;
  const work = model.ctx.work;
  const itemOpen = item !== undefined && !isClosed(statusContext(work), item[work.options.item.fields.status]);
  return { kind: target.kind, hasItem, itemOpen, hasSubItem: target.kind === 'sub' && model.subItem(target.rowId, target.typeId, target.title) !== undefined, readOnly };
}

export function cellMenu(app: App, model: MatrixModel, target: MatrixTarget | undefined, readOnly: boolean): MenuItem[] {
  return lines(app, 'matrix.cell', cellMenuRows(cellFacts(model, target, readOnly)), nounsOf(model), () => '');
}

/** What the commands of the other features act upon when they are run from a cell: the item it holds, in the project of its row. */
export interface CellScope { selection?: { entity: string; ids: string[] }; project?: string; args?: Record<string, unknown> }

/**
 * R-SMX-86, F-PLN-01, R-SCH-106: the item of an item cell is "the selected item" of the commands; a sub-item cell, a fixed
 * column and an empty cell select nothing (From Selected Date and Dependencies need the cell of an activity).
 */
export function cellScope(model: MatrixModel, target: MatrixTarget | undefined, rowId: string | null): CellScope {
  const row = rowId === null ? undefined : model.rows.find((candidate) => candidate.id === rowId);
  if (!row) return {};
  const { level, root, work } = model.ctx;
  const owner = root ? row.id : level.parentField ? row.record[level.parentField] : undefined;
  const project = typeof owner === 'string' && owner !== '' ? { project: owner } : {};
  const item = target?.kind === 'item' ? model.item(row.id, target.typeId) : undefined;
  return item ? { ...project, selection: { entity: work.options.item.entity, ids: [item.id] } } : project;
}

/**
 * F-SCH-30: the scope of a cell with the line of its row named beside it, for the commands of the pack that act on
 * the line whatever the cell (the list of its suppliers): `args.line`.
 */
export function withLine(model: MatrixModel, scope: CellScope, rowId: string | null): CellScope {
  return rowId !== null && model.rows.some((row) => row.id === rowId) ? { ...scope, args: { ...scope.args, line: { entity: model.ctx.level.entity, id: rowId } } } : scope;
}

/** R-SMX-86: the lines the pack adds to the menu of a cell (`features.matrix.menu`), judged on the item of the cell. */
export function packMenu(app: App, model: MatrixModel, scope: CellScope, target?: MatrixTarget): MenuItem[] {
  const offered = sheetMenu(model.ctx.options, model.ctx.sheet);
  const judged = app.menu(offered, { ...scope });
  // R-SCH-78: a sub-item cell is not its item: a gesture of the item that would run on the item's own cell says so here.
  const item = target?.kind === 'sub' ? model.item(target.rowId, target.typeId) : undefined;
  if (!item) return judged;
  const onItem = app.menu(offered, { ...scope, selection: { entity: model.ctx.work.options.item.entity, ids: [item.id] } });
  return judged.map((line, index) => {
    const other = onItem[index];
    return line.kind === 'command' && !line.enabled && other?.kind === 'command' && other.id === line.id && other.enabled ? { ...line, reason: app.t('matrix.reason.subCell') } : line;
  });
}

export interface HeaderContext {
  model: MatrixModel;
  hiddenStages: readonly string[];
  /** R-SMX-89: the row the user was on. */
  activeRowId: string | null;
  readOnly: boolean;
}

/** What the header of a column of the grid stands for. */
export function headerFacts(columnId: string, target: MatrixTarget | undefined, context: HeaderContext): HeaderFacts {
  const { model, activeRowId } = context;
  const base = { hiddenStages: context.hiddenStages, rootSheet: model.ctx.root, rowKnown: activeRowId !== null, readOnly: context.readOnly };
  if (columnId === TOTAL_ID || !target || target.kind === 'total') return { ...base, kind: 'total', isKey: false, hasStage: false, rowHasItem: false };
  if (target.kind === 'fixed') return { ...base, kind: 'fixed', isKey: model.ctx.sheet.keys.includes(target.code), hasStage: false, rowHasItem: false };
  const type = model.allTypes.find((candidate) => candidate.typeId === target.typeId);
  return {
    ...base, kind: target.kind === 'sub' ? 'sub' : 'type', isKey: false, hasStage: type?.stage !== undefined,
    rowHasItem: activeRowId !== null && model.item(activeRowId, target.typeId) !== undefined,
  };
}

export function headerMenu(app: App, columnId: string, target: MatrixTarget | undefined, context: HeaderContext): MenuItem[] {
  const stageName = (id: string): string => context.model.stages.find((stage) => stage.id === id)?.name ?? id;
  return lines(app, 'matrix.header', headerMenuRows(headerFacts(columnId, target, context)), nounsOf(context.model), stageName);
}
