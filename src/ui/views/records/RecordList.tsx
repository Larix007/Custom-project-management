// The list of the records of ANY entity of the pack (F-CFG-01, R-CFG-22):
// text filter and "N / M" counter, multi-selection, the commands its removal
// policy allows, in-place editing, an "add" line, sub-items as a tree, and
// the derived "Used" column when the entity asks for it.
import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MenuItem } from '../../../core/commands';
import type { Rec } from '../../../core/model/records';
import type { ViewColumn } from '../../../core/model/schema';
import {
  counterText, createRecord, filterByText, isActiveRecord, listPolicy, nextSortValue, orderBySort, selfParentField, sortFieldOf,
  treeRows, updateRecords, usageCounts,
} from '../../../core/records';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, type CellEdit, type CommitKind } from '../../kit/grid';
import type { IconName } from '../../kit/icons';
import { SearchInput } from '../../kit/inputs';
import { ContextMenu } from '../../kit/Menu';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { recordColumns, rowTexts, type Row } from './columns';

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
}

const ICONS: Record<string, IconName> = {
  'record.add': 'plus', 'record.addChild': 'subItem', 'record.edit': 'edit', 'record.delete': 'trash',
  'record.activate': 'activate', 'record.deactivate': 'deactivate', 'record.moveUp': 'arrowUp', 'record.moveDown': 'arrowDown',
};

export function RecordList({ entity, scope, viewColumns, onOpen, embedded, testId }: RecordListProps): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const drawer = useUi((state) => state.drawer);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; ids: string[]; items: MenuItem[] } | null>(null);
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
    const rows = treeRows(orderBySort(living, sortField), scope?.field === parentField ? undefined : parentField);
    const used = def.options?.showUsed === true ? usageCounts(ws.store, ws.store.schema(), entity) : undefined;
    const built = recordColumns(app, def, { viewColumns, hidden: scope ? [scope.field, ...Object.keys(scope.preset ?? {})] : [], used, tree: parentField !== undefined });
    return { rows, ...built, parentField, sortField };
  }, [def, entity, scope?.field, scope?.id, version, viewColumns, readOnly.on]);

  const shown = useMemo(
    () => (model ? filterByText(model.rows, filter, (row) => rowTexts(model.columns, row)) : []),
    [model, filter],
  );

  // What is selected here is what the commands act upon (toolbar, shortcuts, palette).
  useLayoutEffect(() => {
    if (embedded) return;
    app.ui.set({ selection: { entity, ids: selected } });
    return () => {
      if (app.ui.get().selection?.entity === entity) app.ui.set({ selection: null });
    };
  }, [entity, selected, embedded]);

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

  /** Create in place: the title typed becomes a record, last of its list. */
  const addInPlace = (text: string): string | void => {
    const values: Record<string, unknown> = { ...preset, [titleField]: text };
    // What only a form can ask (another required field) is asked in the drawer, with the title already there.
    const missing = def.fields.some((field) => field.required && field.default === undefined && field.key !== titleField && !(field.key in preset));
    if (missing) {
      app.openCreate(entity, values, hiddenFields);
      return;
    }
    if (model.sortField) values[model.sortField] = nextSortValue(model.rows.map((row) => row.rec), model.sortField);
    const created = createRecord(ws.store, entity, values, app.gesture('create', def));
    if (!created.ok) return app.say(created.refusal);
  };

  const commit = (edits: CellEdit<Row>[], kind: CommitKind): string | void => {
    const gesture = app.gesture(kind === 'paste' ? 'paste' : kind === 'clear' ? 'clear' : 'edit', def);
    const written = updateRecords(ws.store, entity, edits.map((edit) => ({ id: edit.rowId, patch: { [edit.columnId]: edit.value } })), gesture);
    if (!written.ok) return app.say(written.refusal);
    if (edits.length > 1) app.notifier.note(t('records.cellsWritten', { count: edits.length }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };

  const noun = t('records.items');
  return (
    <section class={`records${embedded ? ' records--embedded' : ''}`} data-testid={testId ?? `list-${entity}`} aria-label={def.labelPlural}>
      <div class="records__bar">
        <div class="records__filter">
          <SearchInput value={filter} onInput={setFilter} label={t('records.filter', { items: def.labelPlural.toLowerCase() })} placeholder={t('records.filter', { items: def.labelPlural.toLowerCase() })} />
        </div>
        <span class="records__counter" data-testid="records-counter" aria-live="polite">{counterText(shown.length, model.rows.length, noun)}</span>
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
          activeRowId={drawer?.mode === 'record' && drawer.entity === entity ? drawer.id : undefined}
          onCommit={commit}
          onProblem={(message) => (message.includes('\n') ? void app.notifier.inform(message, { level: 'warning' }) : app.notifier.note(message, { level: 'warning' }))}
          onSelectionChange={(ids) => setSelected(ids)}
          onOpenRow={(row) => open(row.rec)}
          onContextMenu={(at, ids) => setMenu({ at, ids, items: itemsFor(ids) })}
          rowClass={(row) => (isActiveRecord(def, row.rec) ? undefined : 'grid__row--off')}
          emptyText={t('records.empty', { items: def.labelPlural.toLowerCase() })}
          addRow={{
            placeholder: t('records.addPlaceholder', { item: def.label.toLowerCase() }),
            onAdd: addInPlace,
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
      {menu ? (
        <ContextMenu
          at={menu.at} items={menu.items} label={t('records.actions')} onClose={() => setMenu(null)}
          header={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
          onRun={(id) => {
            const ids = menu.ids;
            setMenu(null);
            run(id, ids);
          }}
        />
      ) : null}
    </section>
  );
}
