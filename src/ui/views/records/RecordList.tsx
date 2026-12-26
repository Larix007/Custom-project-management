// The list of the records of ANY entity of the pack (F-CFG-01, R-CFG-22):
// text filter and "N / M" counter, multi-selection, the commands its removal
// policy allows, in-place editing with the gestures of a spreadsheet (fill,
// multi-cell paste, sort, filters, grouping, export), an "add" line,
// sub-items as a tree, and the derived "Used" column when the entity asks for it.
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MenuItem } from '../../../application/commands';
import type { Rec } from '../../../domain/model/records';
import type { ViewColumn } from '../../../domain/model/schema';
import { today } from '../../../domain/util/dates';
import { counterText, filterByText, isActiveRecord, listPolicy, nextSortValue, displayOrder, selfParentField, sortFieldOf, treeRows, typedTitle, usageCounts, nounOf } from '../../../domain/records';
import { createRecord } from '../../../application/records/actions';
import { writeCells } from '../../../application/records/cell-edits';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, ROW_HEIGHTS, groupRefusals, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
import type { IconName } from '../../kit/icons';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import { cellAsks, takenCells, writeAskedCells } from './asked-writes';
import { recordColumns, rowTexts, type Row } from './columns';
import { entityComputedColumns } from './window-columns';
import { gridTarget, useGridViews } from './GridViews';

export interface RecordListProps {
  entity: string;
  /** Only the records whose field holds this value (the tasks of a project, the criteria of a gate). */
  /** The records of one parent only; `preset` is what a record created here receives besides the link to it. */
  scope?: { field: string; id: string; preset?: Record<string, unknown> };
  viewColumns?: readonly ViewColumn[];
  /** Replaces the opening of the drawer (a project opens its page). */
  onOpen?(rec: Rec): void;
  /** Inside a drawer: no title bar, a shorter grid. */
  embedded?: boolean;
  testId?: string;
  /** Only the records the hosting screen keeps (its favourites); the counter says how many of all. */
  only?(rec: Rec): boolean;
  /** The order the hosting screen lists the records in, before any sort of the grid (quotes by date of receipt). */
  order?(a: Rec, b: Rec): number;
  /** Columns the hosting screen adds after those of the entity (a mark of its own); they are part of the saved views. */
  extraColumns?: readonly GridColumn<Row>[];
  /** What the hosting screen adds to the bar, before the saved views. */
  tools?: ComponentChildren;
}

const ICONS: Record<string, IconName> = {
  'record.add': 'plus', 'record.addChild': 'subItem', 'record.edit': 'edit', 'record.delete': 'trash',
  'record.activate': 'activate', 'record.deactivate': 'deactivate', 'record.moveUp': 'arrowUp', 'record.moveDown': 'arrowDown',
};

/** Sub-items stay under their parent when the list is sorted or filtered. */
const TREE = { depth: (row: Row): number => row.depth };

export function RecordList({ entity, scope, viewColumns, onOpen, embedded, testId, only, order, extraColumns, tools }: RecordListProps): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const drawer = useUi((state) => state.drawer);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const viewIds = useRef<string[]>([]);
  const def = ws.store.entityDef(entity);
  const readOnly = ws.store.readOnly();

  const model = useMemo(() => {
    if (!def) return null;
    const sortField = sortFieldOf(def)?.key;
    const parentField = selfParentField(def);
    const living = ws.store.table(entity).all()
      .filter((rec) => !ws.store.isHidden(entity, rec.id) && (!scope || rec[scope.field] === scope.id));
    // Inside a parent's own list the tree starts at that parent's children.
    // R-CFG-31: the manual order, under the rank an entity asks its rows to be shown by.
    const listed = displayOrder(ws.store, def, living);
    const rows = treeRows(order ? listed.sort(order) : listed, scope?.field === parentField ? undefined : parentField);
    const used = def.options?.showUsed === true ? usageCounts(ws.store, ws.store.schema(), entity) : undefined;
    const built = recordColumns(app, def, { viewColumns, hidden: scope ? [scope.field, ...Object.keys(scope.preset ?? {})] : [], used, tree: parentField !== undefined });
    // F-SCH-26: the columns a feature computes for the rows of this entity (the pack names them in a list window) are on every list of it.
    const added = extraColumns ?? entityComputedColumns(app, entity);
    return { rows, ...built, columns: added ? [...built.columns, ...added] : built.columns, parentField, sortField };
  }, [def, entity, scope?.field, scope?.id, version, viewColumns, readOnly.on, extraColumns, order]);

  const shown = useMemo(
    () => (model ? filterByText(only ? model.rows.filter((row) => only(row.rec)) : model.rows, filter, (row) => rowTexts(model.columns, row)) : []),
    [model, filter, only],
  );

  // What is selected here is what the commands act upon (toolbar, shortcuts, palette).
  useLayoutEffect(() => {
    if (embedded) return;
    app.ui.set({ selection: { entity, ids: selected } });
    return () => {
      if (app.ui.get().selection?.entity === entity) app.ui.set({ selection: null });
    };
  }, [entity, selected, embedded]);

  // The saved views of this list: the same ones in every project.
  const gridViews = useGridViews(
    gridTarget(entity, scope?.field), model?.columns.map((column) => column.id) ?? [],
    (id) => model?.columns.find((column) => column.id === id)?.title ?? def?.fields.find((field) => field.key === id)?.label ?? id,
  );

  if (!def || !model) return null;
  // The ids in the order shown: previous / next of the drawer walk them.
  viewIds.current = shown.map((row) => row.rec.id);
  const policy = listPolicy(def);
  const titleField = def.titleField ?? def.fields[0]?.key ?? '';
  const preset: Record<string, unknown> = scope ? { ...scope.preset, [scope.field]: scope.id } : {};
  const hiddenFields = Object.keys(preset);
  const args = { entity, ids: selected, preset, hidden: hiddenFields, siblings: viewIds.current };
  const run = (id: string, ids: string[] = selected): void => void app.run(id, { args: { ...args, ids } });
  const open = (rec: Rec): void => (onOpen ? onOpen(rec) : app.openRecord(entity, rec.id, viewIds.current));

  const toolbarIds = [
    'record.add', model.parentField ? 'record.addChild' : '', 'record.edit', '-',
    policy.canDelete ? 'record.delete' : '', policy.canActivate ? 'record.activate' : '', policy.canActivate ? 'record.deactivate' : '',
    policy.canMove ? '-' : '', policy.canMove ? 'record.moveUp' : '', policy.canMove ? 'record.moveDown' : '',
  ].filter((id) => id.length > 0);
  const itemsFor = (ids: string[]): MenuItem[] => app.menu(toolbarIds, { args: { ...args, ids } });
  const toolbar = itemsFor(selected);

  /** Create in place: the title typed becomes a record, last of its list. What cannot be named by typing (an entry of the budget) opens its form. */
  const typed = typedTitle(def, hiddenFields);
  const openForm = (values: Record<string, unknown> = preset): void => app.openCreate(entity, values, hiddenFields);
  const addInPlace = (text: string): string | void => {
    const values: Record<string, unknown> = { ...preset, [titleField]: text };
    // What only a form can ask (another required field) is asked in the drawer, with the title already there.
    const missing = def.fields.some((field) => field.required && field.default === undefined && field.key !== titleField && !(field.key in preset));
    if (missing) return openForm(values);
    // A catalogue that places its new records itself (R-CFG-19) is given no order here.
    if (model.sortField && def.options?.autoPlace === undefined) values[model.sortField] = nextSortValue(model.rows.map((row) => row.rec), model.sortField);
    const created = createRecord(ws.store, entity, values, app.gesture('create', def));
    if (created.ok) return;
    // A rule asks for another field (a category, a month): only the form can take it.
    if (created.refusal.field !== undefined && created.refusal.field !== titleField) return openForm(values);
    return app.say(created.refusal);
  };

  /**
   * ONE gesture of the grid (typing, paste, fill, clear, cut) is one use case, one transaction, one
   * history entry; the cells the kernel refuses come back to the grid with their reason (R-SMX-60).
   */
  const edit = (batch: EditBatch<Row>): EditAnswer => {
    const gesture = app.gesture(batch.kind === 'toggle' ? 'edit' : batch.kind, def);
    // R-CFG-23: a record a feature saves itself (the level of a type, with what becomes of its items) leaves the gesture: its question opens.
    const { saves, rest: cells } = takenCells(app, entity, batch.edits.map((cell) => ({ id: cell.rowId, field: cell.columnId, value: cell.value })));
    if (saves.length > 0) void (async () => { for (const save of saves) await save(); })();
    if (cells.length === 0) return { refusals: [], asked: true };
    // R-BUD-87: what a feature asks before a record is written is asked here as the form asks it, for a cell typed
    // as for a block pasted; the cells are written once answered (a No leaves its record as it was).
    const asks = cellAsks(app, entity, cells);
    if (asks.length > 0) {
      void writeAskedCells(app, entity, cells, asks, gesture, gesture.label).then((asked) => {
        if (!asked.ok) return void app.notifier.inform(app.say(asked.refusal), { title: gesture.label, level: 'warning' });
        const refused = groupRefusals(asked.value.refusals.map((cell) => ({ reason: app.say(cell.refusal) })))
          .map((group) => (group.count > 1 ? t('grid.report.cells', { count: group.count, reason: group.reason }) : group.reason));
        if (refused.length > 0) void app.notifier.inform(refused.join('\n'), { title: gesture.label, level: 'warning' });
        else if (asked.value.written > 1) app.notifier.note(t('records.cellsWritten', { count: asked.value.written }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
      });
      return { refusals: [], asked: true };
    }
    const result = writeCells(ws.store, entity, cells, gesture);
    if (!result.ok) {
      const reason = app.say(result.refusal);
      return { refusals: batch.edits.map((cell) => ({ rowId: cell.rowId, columnId: cell.columnId, reason })) };
    }
    const { written, refusals } = result.value;
    if (written > 1) app.notifier.note(t('records.cellsWritten', { count: written }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    return { refusals: refusals.map((refused) => ({ rowId: refused.id, columnId: refused.field, reason: app.say(refused.refusal) })) };
  };

  const noun = t('records.items', { count: model.rows.length });
  return (
    <section class={`records${embedded ? ' records--embedded' : ''}`} data-testid={testId ?? `list-${entity}`} aria-label={def.labelPlural}>
      <div class="records__bar">
        <div class="records__filter">
          <SearchInput value={filter} onInput={setFilter} label={t('records.filter', { items: nounOf(def.labelPlural) })} placeholder={t('records.filter', { items: nounOf(def.labelPlural) })} />
        </div>
        <span class="records__counter" data-testid="records-counter" aria-live="polite">{counterText(shown.length, model.rows.length, noun)}</span>
        {tools}
        {embedded ? null : gridViews.switcher}
        <div class="records__actions" role="toolbar" aria-label={t('records.actions')}>
          {toolbar.map((item, index) => (item.kind === 'separator'
            ? <span key={`s${index}`} class="records__sep" aria-hidden="true" />
            : item.id === 'record.add'
              ? <Button key={item.id} size="sm" variant="primary" icon="plus" disabled={item.enabled ? false : item.reason ?? true} onClick={() => run(item.id)} data-testid="records-add">{t('common.add')}</Button>
              : <IconButton key={item.id} size="sm" icon={ICONS[item.id] ?? 'more'} label={item.label} disabled={item.enabled ? false : item.reason ?? true} onClick={() => run(item.id)} data-testid={`cmd-${item.id}`} />
          ))}
        </div>
      </div>
      <div class="records__grid">
        <DataGrid<Row>
          columns={model.columns} rows={shown} rowId={(row) => row.rec.id} label={def.labelPlural} frozenCount={model.frozenCount}
          testId={`grid-${entity}`}
          // The density of the user is the height of a row, unless the view shown asks for its own.
          rowHeight={ROW_HEIGHTS[app.personal.prefs.density()]}
          viewState={embedded ? undefined : gridViews.state} onViewStateChange={embedded ? undefined : gridViews.onChange}
          activeRowId={drawer?.mode === 'record' && drawer.entity === entity ? drawer.id : undefined}
          onEdit={edit} outline={model.parentField ? TREE : undefined}
          format={(row) => (isActiveRecord(def, row.rec) ? undefined : { tone: 'muted', label: t('kit.inactive') })}
          // What "today" means in the conditional formats the user writes in the view.
          today={today(app.env.clock)}
          onExport={(table, format) => {
            const file = exportTable(app.env, table, format, { csv: csvOptionsFor(ws.config.pack().locale) });
            app.notifier.note(t('records.exported', { file }));
          }}
          onSelectionChange={(ids) => setSelected(ids)}
          onOpenRow={(row) => open(row.rec)}
          // The menu of the cells: the gestures of the grid, then the commands of the records, all from the registry.
          menuItems={(target) => app.menu([...GRID_MENU_IDS, '-', ...toolbarIds], { args: { ...args, ids: target.rowIds } })}
          onMenuRun={(id, target) => run(id, target.rowIds)}
          menuHeader={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
          rowClass={(row) => (isActiveRecord(def, row.rec) ? undefined : 'grid__row--off')}
          emptyText={t('records.empty', { items: nounOf(def.labelPlural) })}
          addRow={{
            placeholder: t(typed ? 'records.addPlaceholder' : 'records.addOpen', { item: nounOf(def.label) }),
            onAdd: addInPlace, onOpen: typed ? undefined : () => run('record.add', []),
            disabled: readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined,
          }}
          rowActions={(row) => (
            <>
              <IconButton size="sm" icon="open" label={t('records.open')} onClick={() => open(row.rec)} data-testid="row-open" />
              {model.parentField && !readOnly.on
                ? <IconButton size="sm" icon="subItem" label={app.registry.label('record.addChild', app.ctx({ args: { entity, ids: [row.rec.id] } }))} onClick={() => run('record.addChild', [row.rec.id])} />
                : null}
              {policy.canDelete && !readOnly.on
                ? <IconButton size="sm" icon="trash" label={t('records.delete')} onClick={() => run('record.delete', [row.rec.id])} />
                : null}
            </>
          )}
        />
      </div>
    </section>
  );
}
