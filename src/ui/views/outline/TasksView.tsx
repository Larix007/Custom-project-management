// The "tree" kind of view: the work of a project as a hierarchical list on
// the shared grid. WBS codes, indent / outdent (Tab, Shift+Tab on the title),
// drag to reorder or re-parent, a line to add in place, roll-ups on the
// parents, dependencies typed by code, a mass change of the selection. Every
// gesture is one use case, hence one history entry.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { writeOutlineCells } from '../../../application/outline/cells';
import { outlineModel } from '../../../application/outline/context';
import { addRow, indentRows, moveRows, outdentRows, stepRow } from '../../../application/outline/gestures';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import type { Refusal, Result } from '../../../domain/model/records';
import type { DropPosition } from '../../../domain/outline/moves';
import { visibleNodes, type OutlineNode } from '../../../domain/outline/tree';
import { counterText, filterByText, listPolicy, nounOf, typedTitle } from '../../../domain/records';
import { today } from '../../../domain/util/dates';
import { isRecursive } from '../../../domain/work/options';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, ROW_HEIGHTS, type EditAnswer, type EditBatch, type GridView } from '../../kit/grid';
import { SearchInput } from '../../kit/inputs';
import { Toggle } from '../../kit/Segmented';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import type { ViewProps } from '../../shell/plugins';
import { rowTexts } from '../records/columns';
import { gridTarget, useGridViews } from '../records/GridViews';
import { outlineColumns, outlineRows, type OutlineRow } from './columns';
import { outlineUi, servicesOf, useOutlineUi } from './state';

const DROP_ATTRIBUTE = 'data-outline-drop';
const MENU_IDS = ['outline.addChild', 'outline.indent', 'outline.outdent', 'outline.bulkEdit'];

/** The rows are a tree: a sort orders the siblings under their parent, a filter shows a match with the rows it sits under. */
const TREE_OUTLINE = { depth: (row: OutlineRow): number => row.indent };

export function TasksView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const { under: asked } = useOutlineUi();
  const drawer = useUi((state) => state.drawer);
  const services = useMemo(() => servicesOf(app), [app]);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [gridView, setGridView] = useState<GridView>({ shown: 0, total: 0, filtered: false, sorted: false });
  const dragged = useRef<string[] | null>(null);
  const marked = useRef<Element | null>(null);
  const readOnly = ws.store.readOnly();
  const folded = outlineUi.folded(projectId);

  const flatCodes = !outlineUi.numbering(projectId).tiers;
  const model = useMemo(() => outlineModel(services, projectId, undefined, { tiers: !flatCodes }), [services, projectId, version, flatCodes]);
  const itemEntity = model?.ctx.options.item.entity ?? view.entity ?? '';
  const itemDef = ws.store.entityDef(itemEntity);
  const gridViews = useGridViews(
    gridTarget(itemEntity, 'outline'), useMemo(() => (model ? outlineColumns(app, model, view.columns, { isFolded: () => false, toggle: () => undefined, draggable: false }).columns.map((column) => column.id) : []), [model, view.columns]),
    (id) => itemDef?.fields.find((field) => field.key === id)?.label ?? id,
  );
  // Which tiers are rows: the items and their sub-items always; the groups and the lines when the view (or the user) asks for them.
  const wantsGroups = gridViews.state.extra?.groups ?? view.options?.groups ?? false;
  const hasTiers = model ? model.outline.nodes.some((node) => node.kind === 'group' || node.kind === 'line') : false;
  const showGroups = wantsGroups === true && hasTiers;
  // The codes follow what is shown: hidden phases take no number (the first task is 1, never 3).
  useEffect(() => { outlineUi.setTiersShown(projectId, wantsGroups === true); }, [projectId, wantsGroups]);
  const sortedOrGrouped = gridView.sorted || gridView.filtered || gridViews.state.groupBy.length > 0 || filter.trim() !== '';
  const blocked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : sortedOrGrouped ? t('outline.blocked') : undefined;

  const built = useMemo(() => {
    if (!model) return null;
    const shown = (node: OutlineNode): boolean => showGroups || node.kind === 'item' || node.kind === 'subItem';
    const rows = outlineRows(model, visibleNodes(model.outline, folded), shown);
    const columns = outlineColumns(app, model, view.columns, {
      isFolded: (key) => folded.has(key), toggle: (key) => outlineUi.toggle(projectId, key), draggable: blocked === undefined,
    });
    return { rows, ...columns, total: model.outline.nodes.filter(shown).length };
  }, [model, showGroups, folded, view.columns, blocked, readOnly.on]);

  const shown = useMemo(() => (built ? filterByText(built.rows, filter, (row) => rowTexts(built.columns as never, row)) : []), [built, filter]);

  // What is selected here is what the commands act upon: those of the breakdown, and those of the records of the first row's entity.
  useLayoutEffect(() => {
    const nodes = selected.map((key) => model?.outline.byKey.get(key)).filter((node): node is OutlineNode => node !== undefined);
    const entity = nodes[0]?.entity ?? itemEntity;
    app.ui.set({ selection: { entity, ids: nodes.filter((node) => node.entity === entity).map((node) => node.id) } });
    outlineUi.set({ selection: { projectId, keys: selected, blocked } });
    return () => {
      app.ui.set({ selection: null });
      if (outlineUi.get().selection?.projectId === projectId) outlineUi.set({ selection: null });
    };
  }, [selected, blocked, projectId, model]);

  // "Add under this row": the add line takes the names of its children, one after the other, until Escape.
  const place = asked?.projectId === projectId ? model?.outline.byKey.get(asked.key) : undefined;
  const leavePlace = (): void => outlineUi.set({ under: null });
  useEffect(() => leavePlace, [projectId]);
  useEffect(() => {
    if (!place || !model) return;
    const { item, subItems } = model.ctx.options;
    const child = place.kind === 'item' && !isRecursive(model.ctx.options) ? subItems?.entity : place.kind === 'subItem' ? undefined : item.entity;
    const def = child ? ws.store.entityDef(child) : undefined;
    if (def && typedTitle(def)) return void (folded.has(place.key) && outlineUi.toggle(projectId, place.key));
    leavePlace();
    const refusal = def ? add('', place.key) : t('outline.cannotHold');
    if (refusal) app.notifier.note(refusal, { level: 'warning' });
  }, [asked]);

  if (!model || !built || !itemDef) return <EmptyState title={t('outline.none')} />;
  const { ctx, outline } = model;
  const recursive = isRecursive(ctx.options);
  const nodeOf = (key: string): OutlineNode | undefined => outline.byKey.get(key);
  const say = (result: Result<unknown>): void => { if (!result.ok) app.notifier.note(app.say(result.refusal), { level: 'warning' }); };
  const label = (key: string): { label: string } => ({ label: t(key, { label: itemDef.label }) });
  const guarded = (run: () => Result<unknown>): void => {
    if (blocked) app.notifier.note(blocked, { level: 'info' });
    else say(run());
  };
  const indent = (keys: string[] = selected): void => guarded(() => indentRows(services, projectId, keys, label('outline.gesture.indent')));
  const outdent = (keys: string[] = selected): void => guarded(() => outdentRows(services, projectId, keys, label('outline.gesture.outdent')));
  const step = (delta: -1 | 1): void => guarded(() => (selected[0] ? stepRow(services, projectId, selected[0], delta, label('outline.gesture.move')) : { ok: true, value: 0 }));
  const siblingIds = (node: OutlineNode): string[] => shown.filter((row) => row.node.entity === node.entity).map((row) => row.node.id);
  const open = (node: OutlineNode): void => app.openRecord(node.entity, node.id, siblingIds(node));

  /** Create in place: under the row asked, else last of the project, or the form when a title is not enough (an activity needs its type). */
  function add(title: string, parentKey?: string): string | void {
    const added = addRow(services, projectId, title, { parentKey }, { label: t('gesture.create', { label: itemDef?.label ?? '' }) });
    if (!added.ok) return app.say(added.refusal);
    if (added.value.form) app.openCreate(added.value.form.entity, added.value.form.values, added.value.form.hidden);
    else if (parentKey && folded.has(parentKey)) outlineUi.toggle(projectId, parentKey);
  }
  const addChild = (node: OutlineNode): void => outlineUi.set({ under: { projectId, key: node.key } });

  const edit = (batch: EditBatch<OutlineRow>): EditAnswer => {
    const gesture = app.gesture(batch.kind === 'toggle' ? 'edit' : batch.kind, itemDef);
    const result = writeOutlineCells(services, projectId, batch.edits.map((cell) => ({ key: cell.rowId, column: cell.columnId, value: cell.value })), gesture);
    if (!result.ok) {
      const reason = app.say(result.refusal);
      return { refusals: batch.edits.map((cell) => ({ rowId: cell.rowId, columnId: cell.columnId, reason })) };
    }
    const { written, refusals } = result.value;
    if (written > 1) app.notifier.note(t('records.cellsWritten', { count: written }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    return { refusals: refusals.map((refused: { key: string; column: string; refusal: Refusal }) => ({ rowId: refused.key, columnId: refused.column, reason: app.say(refused.refusal) })) };
  };

  // Tab and Shift+Tab on the title (or on whole rows) indent and outdent, as in an outliner; elsewhere Tab walks the cells.
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (!target.closest('.grid__scroll') || target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const cells = app.grids.active()?.selectedCells?.() ?? [];
    if (cells.length === 0 || !cells.every((cell) => cell.wholeRow || cell.columnId === built.treeId)) return;
    event.preventDefault();
    event.stopPropagation();
    const keys = Array.from(new Set(cells.map((cell) => cell.rowId)));
    if (event.shiftKey) outdent(keys);
    else indent(keys);
  };

  const clearMark = (): void => {
    marked.current?.removeAttribute(DROP_ATTRIBUTE);
    marked.current = null;
  };
  const dropAt = (event: DragEvent): { row: Element; position: DropPosition } | undefined => {
    const row = (event.target as HTMLElement).closest('tr[data-row-id]');
    if (!row) return undefined;
    const box = row.getBoundingClientRect();
    const ratio = (event.clientY - box.top) / Math.max(1, box.height);
    const node = nodeOf(row.getAttribute('data-row-id') ?? '');
    const inside = node !== undefined && (node.kind !== 'item' || recursive || ctx.options.subItems !== undefined) && node.kind !== 'subItem';
    return { row, position: !inside ? (ratio < 0.5 ? 'before' : 'after') : ratio < 0.28 ? 'before' : ratio > 0.72 ? 'after' : 'inside' };
  };
  const drag = {
    onDragStart: (event: DragEvent): void => {
      const key = (event.target as HTMLElement).closest('[data-outline-grip]')?.getAttribute('data-outline-grip');
      if (!key) return;
      dragged.current = selected.includes(key) ? selected : [key];
      event.dataTransfer?.setData('text/plain', nodeOf(key)?.title ?? key);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    },
    onDragOver: (event: DragEvent): void => {
      const at = dragged.current ? dropAt(event) : undefined;
      if (!at) return;
      event.preventDefault();
      if (marked.current !== at.row) clearMark();
      at.row.setAttribute(DROP_ATTRIBUTE, at.position);
      marked.current = at.row;
    },
    onDragLeave: (event: DragEvent): void => { if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) clearMark(); },
    onDragEnd: (): void => { clearMark(); dragged.current = null; },
    onDrop: (event: DragEvent): void => {
      const at = dragged.current ? dropAt(event) : undefined;
      const keys = dragged.current;
      clearMark();
      dragged.current = null;
      if (!at || !keys) return;
      event.preventDefault();
      guarded(() => moveRows(services, projectId, keys, at.row.getAttribute('data-row-id') ?? '', at.position, label('outline.gesture.move')));
    },
  };

  const policy = listPolicy(itemDef);
  const recordArgs = (nodes: OutlineNode[]): Record<string, unknown> => {
    const entity = nodes[0]?.entity ?? itemEntity;
    return { entity, ids: nodes.filter((node) => node.entity === entity).map((node) => node.id) };
  };
  const nodesOf = (keys: readonly string[]): OutlineNode[] => keys.map(nodeOf).filter((node): node is OutlineNode => node !== undefined);
  const off = (reason: string | undefined, need: boolean): string | boolean => reason ?? (need ? false : t('outline.selectRow'));
  const noun = t('records.items', { count: built.total });
  const parents = outline.nodes.filter((node) => node.children.length > 0).map((node) => node.key);

  return (
    <section class="records outline" data-testid={`view-${view.id}`} aria-label={view.label} onKeyDownCapture={onKey} {...drag}>
      <div class="records__bar">
        <div class="records__filter">
          <SearchInput value={filter} onInput={setFilter} label={t('records.filter', { items: nounOf(itemDef.labelPlural) })} placeholder={t('records.filter', { items: nounOf(itemDef.labelPlural) })} />
        </div>
        <span class="records__counter" data-testid="records-counter" aria-live="polite">{counterText(shown.length, built.total, noun)}</span>
        {gridViews.switcher}
        {hasTiers ? (
          <Toggle
            checked={showGroups} label={t('outline.showGroups', { groups: (model.options.group ? ws.store.entityDef(model.options.group.entity)?.labelPlural : ctx.levels[1]?.labelPlural) ?? '' })}
            onChange={(value) => gridViews.onChange({ ...gridViews.state, extra: { ...gridViews.state.extra, groups: value } })}
          />
        ) : null}
        <div class="records__actions" role="toolbar" aria-label={t('records.actions')}>
          <Button size="sm" variant="primary" icon="plus" disabled={readOnly.on ? blocked ?? true : false} onClick={() => void app.run('record.add', { args: { entity: itemEntity, preset: rootPreset(model, projectId), hidden: Object.keys(rootPreset(model, projectId)) } })} data-testid="records-add">{t('common.add')}</Button>
          <span class="records__sep" aria-hidden="true" />
          <IconButton size="sm" icon="chevronLeft" label={t('outline.outdent')} disabled={off(blocked, selected.length > 0)} onClick={() => outdent()} data-testid="outline-outdent" />
          <IconButton size="sm" icon="chevronRight" label={t('outline.indent')} disabled={off(blocked, selected.length > 0)} onClick={() => indent()} data-testid="outline-indent" />
          <IconButton size="sm" icon="arrowUp" label={t('records.moveUp')} disabled={off(blocked, selected.length === 1)} onClick={() => step(-1)} data-testid="outline-up" />
          <IconButton size="sm" icon="arrowDown" label={t('records.moveDown')} disabled={off(blocked, selected.length === 1)} onClick={() => step(1)} data-testid="outline-down" />
          <span class="records__sep" aria-hidden="true" />
          <IconButton size="sm" icon="edit" label={t('outline.bulkEdit')} disabled={off(readOnly.on ? blocked : undefined, selected.length > 0)} onClick={() => outlineUi.set({ bulk: { projectId, keys: selected } })} data-testid="outline-bulk" />
          {policy.canDelete ? <IconButton size="sm" icon="trash" label={t('records.delete')} disabled={off(readOnly.on ? blocked : undefined, selected.length > 0)} onClick={() => void app.run('record.delete', { args: recordArgs(nodesOf(selected)) })} data-testid="cmd-record.delete" /> : null}
          <span class="records__sep" aria-hidden="true" />
          <IconButton size="sm" icon="chevronUp" label={t('outline.collapseAll')} disabled={parents.length === 0} onClick={() => outlineUi.setFolded(projectId, parents)} data-testid="outline-collapse-all" />
          <IconButton size="sm" icon="chevronDown" label={t('outline.expandAll')} disabled={folded.size === 0} onClick={() => outlineUi.setFolded(projectId, [])} data-testid="outline-expand-all" />
          <IconButton size="sm" icon="settings" label={t('outline.options')} onClick={() => outlineUi.set({ options: true })} data-testid="outline-options" />
        </div>
      </div>
      <div class="records__grid">
        <DataGrid<OutlineRow>
          columns={built.columns} rows={shown} rowId={(row) => row.node.key} label={view.label} frozenCount={built.frozenCount}
          testId={`grid-${itemEntity}`} rowHeight={ROW_HEIGHTS[app.personal.prefs.density()]} outline={TREE_OUTLINE}
          viewState={gridViews.state} onViewStateChange={gridViews.onChange} onViewChange={setGridView}
          activeRowId={drawer?.mode === 'record' ? shown.find((row) => row.node.entity === drawer.entity && row.node.id === drawer.id)?.node.key : undefined}
          onEdit={edit} today={today(app.env.clock)}
          onExport={(table, format) => {
            const file = exportTable(app.env, table, format, { csv: csvOptionsFor(ws.config.pack().locale) });
            app.notifier.note(t('records.exported', { file }));
          }}
          onSelectionChange={(ids) => setSelected(ids)}
          onOpenRow={(row) => open(row.node)}
          menuItems={(target) => app.menu([...GRID_MENU_IDS, '-', ...MENU_IDS, '-', 'record.edit', policy.canDelete ? 'record.delete' : ''].filter((id) => id !== ''), { args: recordArgs(nodesOf(target.rowIds)) })}
          onMenuRun={(id, target) => void app.run(id, { args: { ...recordArgs(nodesOf(target.rowIds)), keys: target.rowIds } })}
          menuHeader={readOnly.on ? blocked : undefined}
          rowClass={(row) => `outline-row outline-row--${row.node.kind}${row.hasChildren ? ' outline-row--parent' : ''}`}
          cellClass={(row, column) => (row.roll && (column.id === ctx.options.item.fields.end || column.id === ctx.options.item.fields.start || column.id === model.options.fields.effort)
            && (row.node.kind !== 'item' ? row.node.kind !== 'subItem' : column.id === model.options.fields.effort ? row.roll.computed.effort : row.roll.computed.dates) ? 'outline-computed' : undefined)}
          emptyText={t('records.empty', { items: nounOf(itemDef.labelPlural) })}
          addRow={{
            placeholder: place ? t('outline.addUnder', { title: place.title }) : t('records.addPlaceholder', { item: nounOf(itemDef.label) }),
            onAdd: (text) => add(text, place?.key), place: place ? { key: place.key, onLeave: leavePlace } : undefined,
            disabled: readOnly.on ? blocked : undefined,
          }}
          rowActions={(row) => (
            <>
              <IconButton size="sm" icon="open" label={t('records.open')} onClick={() => open(row.node)} data-testid="row-open" />
              {!readOnly.on && row.node.kind !== 'subItem' && (row.node.kind !== 'item' || recursive || ctx.options.subItems)
                ? <IconButton size="sm" icon="subItem" label={t('outline.addChild')} onClick={() => addChild(row.node)} data-testid="row-add-child" />
                : null}
              {!readOnly.on && listPolicy(ws.store.entityDef(row.node.entity) ?? itemDef).canDelete
                ? <IconButton size="sm" icon="trash" label={t('records.delete')} onClick={() => void app.run('record.delete', { args: { entity: row.node.entity, ids: [row.node.id] } })} />
                : null}
            </>
          )}
        />
      </div>
    </section>
  );
}

/** What a record created from the toolbar receives: the project it belongs to. */
function rootPreset(model: NonNullable<ReturnType<typeof outlineModel>>, projectId: string): Record<string, unknown> {
  const field = model.ctx.levels[0]?.workItemField;
  return field ? { [field]: projectId } : {};
}
