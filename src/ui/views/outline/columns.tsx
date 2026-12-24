// The columns of the Tasks grid: those of the work item (derived from its
// definition, as in any list), with the tree drawn in its title, the WBS
// code before it and the dependencies typed by code after it. A row of
// another tier answers the columns that mean something for it through the
// columns of its own entity: the same reading rules as in its own list.
import type { ComponentChildren } from 'preact';
import type { OutlineModel } from '../../../application/outline/context';
import type { ViewColumn } from '../../../domain/model/schema';
import { predecessorCodes, readPredecessors, itemLinkField } from '../../../domain/outline/deps';
import type { NodeRollUp } from '../../../domain/outline/rollup';
import { CODE_COLUMN, displayRecord, fieldFor, isComputedCell, LINKS_COLUMN, NAME_COLUMN, treeColumn } from '../../../domain/outline/rows';
import type { OutlineNode } from '../../../domain/outline/tree';
import { containerField } from '../../../domain/records';
import type { GridColumn } from '../../kit/grid';
import { Icon } from '../../kit/icons';
import type { App } from '../../shell/app-model';
import { recordColumns, type Row } from '../records/columns';

export interface OutlineRow extends Row {
  node: OutlineNode;
  roll: NodeRollUp | undefined;
  /** The row as the list of its own entity would show it. */
  own: Row;
  /** Its depth among the rows shown. */
  indent: number;
}

export interface TreeCellOptions {
  isFolded(key: string): boolean;
  toggle(key: string): void;
  /** Whether rows can be dragged now. */
  draggable: boolean;
}

/** The rows of the grid for the nodes shown, in order. `shown` says which tiers are rows. */
export function outlineRows(model: OutlineModel, nodes: readonly OutlineNode[], shown: (node: OutlineNode) => boolean): OutlineRow[] {
  const rows: OutlineRow[] = [];
  for (const node of nodes) {
    if (!shown(node)) continue;
    let indent = 0;
    for (let current = node.parent; current && current.kind !== 'root'; current = current.parent) if (shown(current)) indent += 1;
    const roll = model.rollUps.get(node.key);
    const hasChildren = node.children.some(shown);
    rows.push({
      rec: displayRecord(model.ctx, model.options, node, roll), depth: indent, hasChildren, node, roll, indent,
      own: { rec: node.rec, depth: indent, hasChildren },
    });
  }
  return rows;
}

export function outlineColumns(
  app: App, model: OutlineModel, viewColumns: readonly ViewColumn[] | undefined, tree: TreeCellOptions,
): { columns: GridColumn<OutlineRow>[]; frozenCount: number; treeId: string } {
  const { t } = app;
  const { ctx, options } = model;
  const store = app.ws.store;
  const itemDef = store.entityDef(ctx.options.item.entity)!;
  const container = containerField(itemDef, app.projectEntity);
  const hidden = [container, ...ctx.levels.map((level) => level.workItemField)].filter((field): field is string => typeof field === 'string');
  const base = recordColumns(app, itemDef, { viewColumns, hidden });
  const subDef = ctx.options.subItems && ctx.options.subItems.entity !== itemDef.key ? store.entityDef(ctx.options.subItems.entity) : undefined;
  const subColumns = new Map((subDef ? recordColumns(app, subDef).columns : []).map((column) => [column.id, column]));
  const treeId = treeColumn(ctx);
  const readOnly = store.readOnly();
  const locked = (): string => t('readOnly.banner', { reason: readOnly.reason ?? '' });

  /** The column of the entity of a sub-item row that stands for a column of the item. */
  const delegate = (row: OutlineRow, columnId: string): GridColumn<Row> | undefined =>
    (row.node.kind === 'subItem' ? subColumns.get(fieldFor(ctx, row.node, columnId) ?? '') : undefined);

  const wrap = (column: GridColumn<Row>): GridColumn<OutlineRow> => ({
    ...column,
    value: (row) => { const other = delegate(row, column.id); return other ? other.value(row.own) : column.value(row); },
    text: (row) => { const other = delegate(row, column.id); return other ? other.text?.(row.own) ?? '' : column.text?.(row) ?? ''; },
    editText: (row) => {
      const other = delegate(row, column.id);
      // A computed cell is not edited; a plain row edits its own stored value, not the one shown.
      return other ? other.editText?.(row.own) ?? '' : column.editText?.(row.node.kind === 'item' ? row.own : row) ?? '';
    },
    render: column.render || subColumns.size > 0 ? (row, text) => {
      const other = delegate(row, column.id);
      if (other) return other.render ? other.render(row.own, text) : text;
      return column.render && (row.node.kind === 'item' || row.rec[column.id] !== undefined) ? column.render(row, text) : text;
    } : undefined,
    choices: column.choices || subColumns.size > 0 ? (row) => {
      const other = delegate(row, column.id);
      return other ? other.choices?.(row.own) ?? [] : row.node.kind === 'item' ? column.choices?.(row.own) ?? [] : [];
    } : undefined,
    parse: (typed, row) => {
      const other = delegate(row, column.id);
      if (other) return other.parse ? other.parse(typed, row.own) : { ok: true, value: typed };
      if (row.node.kind !== 'item') return { ok: true, value: typed.trim() };
      return column.parse ? column.parse(typed, row.own) : { ok: true, value: typed };
    },
    editable: (row) => {
      if (readOnly.on) return locked();
      const title = column.title;
      if (isComputedCell(ctx, options, row.node, row.roll, column.id)) return t('outline.computed', { column: title });
      if (row.node.kind === 'item') return typeof column.editable === 'function' ? column.editable(row.own) : column.editable ?? false;
      if (!fieldFor(ctx, row.node, column.id)) return t('outline.noField', { column: title });
      const other = delegate(row, column.id);
      return other ? (typeof other.editable === 'function' ? other.editable(row.own) : other.editable ?? false) : true;
    },
  });

  const treeCell = (row: OutlineRow, text: string): ComponentChildren => (
    <span class={`outline-cell outline-cell--${row.node.kind}`} data-outline-key={row.node.key}>
      {tree.draggable
        ? <span class="outline-cell__grip" draggable data-outline-grip={row.node.key} title={t('outline.drag')} aria-hidden="true" onMouseDown={(event) => event.stopPropagation()} />
        : null}
      {row.hasChildren ? (
        <button
          type="button" class="outline-cell__toggle" data-testid="outline-toggle" aria-expanded={!tree.isFolded(row.node.key)}
          aria-label={t(tree.isFolded(row.node.key) ? 'outline.expand' : 'outline.collapse', { title: row.node.title })}
          onMouseDown={(event) => event.stopPropagation()} onDblClick={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); tree.toggle(row.node.key); }}
        >
          <Icon name={tree.isFolded(row.node.key) ? 'chevronRight' : 'chevronDown'} size="sm" />
        </button>
      ) : <span class="outline-cell__toggle outline-cell__toggle--none" />}
      {row.node.color ? <span class="outline-cell__dot" style={{ background: row.node.color }} /> : null}
      <span class="outline-cell__title">{text}</span>
    </span>
  );

  const columns = base.columns.map(wrap);
  let treeAt = columns.findIndex((column) => column.id === treeId);
  if (treeAt < 0) {
    // The work item has no title of its own (it is named by its type): the tree gets its own column.
    columns.unshift({
      id: NAME_COLUMN, title: itemDef.label, kind: 'text', width: 320, pin: 'left',
      value: (row) => row.node.title, text: (row) => row.node.title,
      parse: (typed) => ({ ok: true, value: typed.trim() }),
      editable: (row) => (readOnly.on ? locked() : fieldFor(ctx, row.node, NAME_COLUMN) ? true : t('outline.noField', { column: itemDef.label })),
    });
    treeAt = 0;
  }
  const treeCol = columns[treeAt]!;
  treeCol.indent = (row) => row.indent;
  treeCol.render = treeCell;

  // The WBS code: computed from the tree, never typed.
  columns.unshift({
    id: CODE_COLUMN, title: t('outline.column.code'), kind: 'text', width: 86, pin: 'left', sortable: false,
    value: (row) => row.node.code, text: (row) => row.node.code,
    render: (_row, text) => <span class="outline-code">{text}</span>,
    editable: () => t('outline.codeComputed'),
  });

  const linkField = itemLinkField(ctx);
  if (linkField) {
    const outline = model.outline;
    const codes = (row: OutlineRow): string => predecessorCodes(ctx, outline, row.node);
    // The dependencies are typed by code; the raw list of references gives way to it.
    const at = columns.findIndex((column) => column.id === linkField);
    const column: GridColumn<OutlineRow> = {
      id: LINKS_COLUMN, title: itemDef.fields.find((field) => field.key === linkField)?.label ?? t('outline.column.links'), kind: 'text', width: 130,
      band: at >= 0 ? columns[at]!.band : undefined, series: false,
      value: codes, text: codes,
      parse: (typed, row) => {
        const read = readPredecessors(ctx, outline, row.node, typed);
        return read.ok ? { ok: true, value: read.value } : { ok: false, problem: app.say(read.refusal) };
      },
      editable: (row) => (readOnly.on ? locked() : row.node.kind === 'item' ? true : t('outline.noField', { column: t('outline.column.links') })),
    };
    if (at >= 0) columns.splice(at, 1, column);
    else columns.push(column);
  }
  return { columns, frozenCount: Math.max(2, base.frozenCount + 1), treeId: treeCol.id };
}
