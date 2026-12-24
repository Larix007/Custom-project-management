// The side drawer of a record: its generated form (the same layout locked in
// read-only), the lists of what it contains, previous / next among the rows
// it was opened from. A new record is entered in the same drawer.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { EntityDef } from '../../../domain/model/schema';
import { childPreset, containerField, listPolicy, nextSortValue, recordTitle, sortFieldOf, type DraftProblem } from '../../../domain/records';
import { createRecord, updateRecord } from '../../../application/records/actions';
import { IconButton } from '../../kit/Button';
import { Drawer } from '../../kit/Drawer';
import { EntityForm } from '../../kit/form';
import { Tabs } from '../../kit/Tabs';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { setDrawerGuard, type App } from '../../shell/app-model';
import type { DrawerState } from '../../shell/ui-state';
import { siblingsOf } from './commands';
import { RecordList } from './RecordList';

/** The entities whose records live inside a record of this one (criteria of a gate, sub-tasks of a task). */
function childLists(app: App, def: EntityDef): { def: EntityDef; field: string }[] {
  // A project shows what it contains on its own page, view by view.
  if (def.key === app.projectEntity) return [];
  const children: { def: EntityDef; field: string }[] = [];
  for (const candidate of app.ws.store.schema()) {
    const links = !candidate.parent ? [] : Array.isArray(candidate.parent) ? candidate.parent : [candidate.parent];
    for (const link of links) if (link.entity === def.key) children.push({ def: candidate, field: link.field });
  }
  return children;
}

/** The child list a pack shows under the form of its parent: `options.detailList` = "entity" or "entity.field". */
function detailList(def: EntityDef, children: readonly { def: EntityDef; field: string }[]): { def: EntityDef; field: string } | undefined {
  const named = def.options?.detailList;
  return typeof named === 'string' ? children.find((child) => child.def.key === named || `${child.def.key}.${child.field}` === named) : undefined;
}

export function RecordDrawer(): JSX.Element | null {
  const app = useApp();
  const drawer = useUi((state) => state.drawer);
  useDataVersion();
  if (!drawer) return null;
  const def = app.ws.store.entityDef(drawer.entity);
  if (!def) return null;
  return <DrawerBody key={drawer.mode === 'record' ? `${drawer.entity}:${drawer.id}` : `new:${drawer.entity}`} drawer={drawer} def={def} />;
}

function DrawerBody({ drawer, def }: { drawer: DrawerState; def: EntityDef }): JSX.Element | null {
  const app = useApp();
  const { t, ws, notifier } = app;
  const [tab, setTab] = useState('details');
  const dirty = useRef(false);
  const record = drawer.mode === 'record' ? ws.store.table(def.key).get(drawer.id) : undefined;
  const gone = drawer.mode === 'record' && (!record || ws.store.isHidden(def.key, drawer.id));

  // Leaving entries that are not saved is asked, never silent; the default answer keeps them.
  useEffect(() => {
    setDrawerGuard(app, async () => {
      if (!dirty.current) return true;
      return notifier.confirm(t('records.discard'), { title: t('records.discardTitle'), yes: t('records.discardYes'), no: t('records.discardNo') });
    });
    return () => setDrawerGuard(app, null);
  }, [app]);
  // The record was deleted elsewhere (undo, another list): nothing is left to show.
  useEffect(() => {
    if (gone) app.ui.set({ drawer: null });
  }, [gone]);
  if (gone) return null;

  const readOnly = ws.store.readOnly();
  const refused = (refusal: { code: string; message: string; field?: string; params?: Record<string, unknown> }): DraftProblem[] =>
    [{ field: refusal.field, code: refusal.code, message: refusal.message, params: refusal.params }];
  const form = {
    def, lists: ws.lists, narrow: true, kinds: (kind: string) => app.plugins.fieldKinds.get(kind),
    refs: (field: Parameters<App['refs']>[1]) => app.refs(def, field, record ?? (drawer.mode === 'create' ? drawer.preset : undefined)),
    refLabel: app.refLabel, problemText: app.problemText,
    onDirtyChange: (value: boolean) => { dirty.current = value; },
    onCancel: () => app.closeDrawer(),
  };

  // The form as the workspace arranged it, the arrangement of the user over it when the workspace allows one.
  const arranged = app.personal.prefs.formLayout(def);
  const laid = (hiddenHere: readonly string[]) => ({ hidden: [...hiddenHere, ...(arranged.hidden ?? [])], order: arranged.order, groups: arranged.groups });

  if (drawer.mode === 'create') {
    const hidden = drawer.hidden ?? [];
    return (
      <Drawer title={app.newLabel(def)} eyebrow={def.labelPlural} onClose={() => app.closeDrawer()} testId="drawer">
        <EntityForm
          {...form} mode="create" preset={drawer.preset} layout={laid(hidden)}
          onSubmit={(values) => {
            const sortField = sortFieldOf(def)?.key;
            // A catalogue that places its new records itself (R-CFG-19) is given no order here.
            if (sortField && values[sortField] === undefined && def.options?.autoPlace === undefined) {
              values[sortField] = nextSortValue(siblingsOf(app, def, { id: '', _v: 0, ...values }), sortField);
            }
            const created = createRecord(ws.store, def.key, values, app.gesture('create', def));
            if (!created.ok) return refused(created.refusal);
            dirty.current = false;
            app.ui.set({ drawer: null });
            notifier.note(t('records.created', { label: def.label, title: recordTitle(def, created.value, ws.store) }));
            // A new project is opened at once: that is where its content is entered.
            if (def.key === app.projectEntity) app.navigate({ page: 'project', projectId: created.value.id });
          }}
        />
      </Drawer>
    );
  }

  if (!record) return null;
  const siblings = drawer.siblings ?? [];
  const index = siblings.indexOf(record.id);
  const step = (delta: number): void => {
    const next = siblings[index + delta];
    if (next) app.openRecord(def.key, next, siblings);
  };
  const everyChild = childLists(app, def);
  // F-BUD-40: a record with a child grid: the pack names the list shown under the form itself (an order and its lines), not behind a tab.
  const detail = detailList(def, everyChild);
  const children = everyChild.filter((child) => child !== detail);
  const count = (child: { def: EntityDef; field: string }): number =>
    ws.store.table(child.def.key).find(child.field, record.id).filter((rec) => !ws.store.isHidden(child.def.key, rec.id)).length;
  // The tabs features plug in (dependencies, comments, history) come after the lists of what the record contains.
  const panels = Array.from(app.plugins.recordPanels.entries()).filter(([, panel]) => panel.applies?.(app, def.key) ?? true);
  const tabs = [
    { id: 'details', label: t('records.details') },
    ...children.map((child) => ({
      id: `${child.def.key}.${child.field}`, count: count(child),
      label: child.def.key === def.key && typeof def.options?.subItemLabel === 'string' ? `${def.options.subItemLabel}s` : child.def.labelPlural,
    })),
    ...panels.map(([id, panel]) => ({ id: `panel:${id}`, label: t(panel.title), count: panel.count?.(app, def.key, record.id) })),
  ];
  const active = tabs.some((item) => item.id === tab) ? tab : 'details';
  const shownChild = children.find((child) => `${child.def.key}.${child.field}` === active);
  const shownPanel = panels.find(([id]) => `panel:${id}` === active)?.[1];
  const container = containerField(def, app.projectEntity);

  return (
    <Drawer
      title={recordTitle(def, record, ws.store)} eyebrow={`${def.label} · ${record.id}`} testId="drawer" wide={everyChild.length > 0 || panels.length > 0}
      onClose={() => app.closeDrawer()}
      onPrevious={siblings.length > 1 ? () => step(-1) : undefined} onNext={siblings.length > 1 ? () => step(1) : undefined}
      previousDisabled={index <= 0} nextDisabled={index < 0 || index >= siblings.length - 1}
      actions={listPolicy(def).canDelete && !readOnly.on
        ? <IconButton icon="trash" label={t('records.delete')} onClick={() => void app.run('record.delete', { args: { entity: def.key, ids: [record.id] } })} />
        : undefined}
    >
      {tabs.length > 1 ? <Tabs tabs={tabs} active={active} onChange={setTab} label={def.label} class="drawer__tabs" /> : null}
      {shownPanel ? <shownPanel.component entity={def.key} id={record.id} /> : shownChild ? (
        <RecordList
          entity={shownChild.def.key} embedded testId={`children-${shownChild.def.key}`}
          scope={{ field: shownChild.field, id: record.id, preset: childPreset(shownChild.def, shownChild.field, def, record) }}
        />
      ) : (<>
        <EntityForm
          {...form} mode={readOnly.on ? 'view' : 'edit'} record={record} layout={laid(container ? [container] : [])}
          onSubmit={(values) => {
            // An unchanged form writes nothing (R-APP-31).
            if (Object.keys(values).length === 0) {
              app.ui.set({ drawer: null });
              return;
            }
            const updated = updateRecord(ws.store, def.key, record.id, values, { expectedVersion: record._v, gesture: app.gesture('edit', def) });
            if (!updated.ok) return refused(updated.refusal);
            dirty.current = false;
            notifier.note(t('records.saved', { label: def.label }));
          }}
        />
        {detail ? (
          <section class="record-detail" data-testid="record-detail" aria-label={detail.def.labelPlural}>
            <h3 class="record-detail__title">{detail.def.labelPlural} ({count(detail)})</h3>
            <RecordList
              entity={detail.def.key} embedded testId={`children-${detail.def.key}`}
              scope={{ field: detail.field, id: record.id, preset: childPreset(detail.def, detail.field, def, record) }}
            />
          </section>
        ) : null}
      </>)}
    </Drawer>
  );
}
