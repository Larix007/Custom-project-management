// The side drawer of a record: its generated form (the same layout locked in
// read-only), the lists of what it contains, previous / next among the rows
// it was opened from. A new record is entered in the same drawer.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { workspaceLayout } from '../../../domain/config/form-layout';
import { gestureLabel, isPresetOpening, layoutWithTaken, listWindowsOf, missingRequirement, withCaptions } from '../../../domain/config/form-windows';
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import { childPreset, containerField, listPolicy, recordTitle, type DraftProblem } from '../../../domain/records';
import { quickCreate, quickEntity } from '../../../application/records/quick-create';
import { fieldLocksFor } from '../../../application/plugins/plugins';
import { IconButton } from '../../kit/Button';
import { Drawer } from '../../kit/Drawer';
import { EntityForm, formGroups, type FormState } from '../../kit/form';
import { tabPanel, Tabs } from '../../kit/Tabs';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { setDrawerGuard, type App } from '../../shell/app-model';
import type { DrawerState } from '../../shell/ui-state';
import { RecordList } from './RecordList';
import { leftPatch, lockedFields, partChoices, partDefaults, partInput, recordWindow, titleOf, windowSections } from './window';
import { saveCreation, saveEdit } from './window-save';
import { ExtraSection, WindowList, windowTitleOf } from './WindowSections';
import { drawerTabs, windowTab } from './window-state';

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

/** Where a record listed in a list window of its parent goes back to: that window, on the parent. */
function formsBack(app: App, def: EntityDef, record: { [key: string]: unknown }): { title: string; open(): void } | undefined {
  const spec = recordWindow(app, def.key).feature.windows?.find((candidate) => candidate.entity === def.key);
  const parentId = spec ? record[spec.parentField] : undefined;
  const parentKey = spec ? def.fields.find((field) => field.key === spec.parentField)?.ref : undefined;
  if (!spec || typeof parentId !== 'string' || !parentKey) return undefined;
  return {
    title: spec.label ?? def.labelPlural,
    open: () => { drawerTabs.want({ entity: parentKey, id: parentId, tab: windowTab(spec.id) }); app.openRecord(parentKey, parentId); },
  };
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

function DrawerBody({ drawer, def: entityDef }: { drawer: DrawerState; def: EntityDef }): JSX.Element | null {
  const app = useApp();
  const { t, ws, notifier } = app;
  const [tab, setTab] = useState(() => (drawer.mode === 'record' ? drawerTabs.take(drawer.entity, drawer.id) : undefined) ?? 'details');
  // The list window this form was asked from (its Add): the record created goes back to it.
  const openedAt = useRef(Date.now());
  const dirty = useRef(false);
  const record = drawer.mode === 'record' ? ws.store.table(entityDef.key).get(drawer.id) : undefined;
  const gone = drawer.mode === 'record' && (!record || ws.store.isHidden(entityDef.key, drawer.id));
  // The window as the pack describes it: its captions over the labels of the entity, its sections, its parts.
  const win = recordWindow(app, entityDef.key);
  const def = withCaptions(entityDef, win.spec);

  // Leaving entries that are not saved is asked, never silent; the default answer keeps them.
  useEffect(() => {
    setDrawerGuard(app, async () => {
      if (!dirty.current) return true;
      return notifier.confirm(t('records.discard'), { title: t('records.discardTitle'), yes: t('records.discardYes'), no: t('records.discardNo') });
    });
    return () => setDrawerGuard(app, null);
  }, [app]);
  // The record was deleted elsewhere (undo, another list): nothing is left to show; the pack may say so in its words.
  useEffect(() => {
    if (!gone) return;
    app.ui.set({ drawer: null });
    if (win.spec.gone) notifier.note(win.spec.gone, { level: 'warning' });
  }, [gone]);
  // F-SCH-24: a record that needs others to exist (a PN Level needs a project and a part) says which one is missing, and does not open.
  const missing = drawer.mode === 'create' ? missingRequirement(win.spec, (entity) => ws.store.table(entity).all().some((rec) => !ws.store.isHidden(entity, rec.id))) : undefined;
  useEffect(() => {
    if (missing === undefined) return;
    app.ui.set({ drawer: null });
    notifier.note(missing, { level: 'warning' });
  }, [missing]);
  // A command asked for one of the lists of the window while it was already open on this record.
  useEffect(() => drawerTabs.subscribe(() => {
    const wanted = drawer.mode === 'record' ? drawerTabs.take(drawer.entity, drawer.id) : undefined;
    if (wanted) setTab(wanted);
  }), [drawer]);
  if (gone || missing !== undefined) return null;

  // F-SCH-17, F-SCH-18, F-SCH-24: Cancel in a form asked from a list window (its Add, its Edit) leads back to that list.
  const leave = (): void => {
    const from = drawerTabs.origin(openedAt.current);
    if (!from || !ws.store.table(from.entity).get(from.id) || ws.store.isHidden(from.entity, from.id)) return app.closeDrawer();
    drawerTabs.want(from);
    app.openRecord(from.entity, from.id);
  };
  const readOnly = ws.store.readOnly();
  const mode = drawer.mode === 'create' ? 'create' as const : readOnly.on ? 'view' as const : 'edit' as const;
  const input = (state: FormState) => partInput(def, mode, record, state);
  const form = {
    def, lists: ws.lists, narrow: true, kinds: (kind: string) => app.plugins.fieldKinds.get(kind),
    refs: (field: Parameters<App['refs']>[1]) => app.refs(def, field, record ?? (drawer.mode === 'create' ? drawer.preset : undefined)),
    refLabel: app.refLabel,
    createRef: (field: FieldDef) => {
      const target = quickEntity(ws.store, field);
      return target ? { add: (name: string) => {
        const made = quickCreate(ws.store, target, name, app.gesture('create', target).label);
        return made.ok ? { value: made.value.id } : { problem: app.say(made.refusal) };
      } } : undefined;
    },
    // What the pack says of a required field left empty wins over the sentence of the engine.
    problemText: (problem: DraftProblem) => (problem.code === 'REQUIRED' && problem.field ? win.spec.required?.[problem.field] : undefined) ?? app.problemText(problem),
    onDirtyChange: (value: boolean) => { dirty.current = value; },
    onCancel: leave,
    errorsHeading: win.spec.errorsHeading, cancelLabel: win.spec.cancel, closeLabel: win.spec.close, submitLabel: win.spec.save,
    onFieldLeft: win.parts.length > 0 ? (key: string, state: FormState) => leftPatch(app, win, input(state), key) : undefined,
    lockedNow: (state: FormState) => lockedFields(app, win, input(state)),
    choicesFor: win.parts.length > 0 ? (field: Parameters<App['refs']>[1], state: FormState) => partChoices(app, win, input(state), field) : undefined,
    renderSection: (section: { id: string }, state: FormState) => {
      const extra = win.spec.extras?.find((candidate) => candidate.id === section.id);
      return extra ? <ExtraSection def={def} mode={mode} record={record} extra={extra} state={state} /> : null;
    },
  };

  // The form as the workspace arranged it, the arrangement of the user over it when the workspace allows one.
  const arranged = layoutWithTaken(app.personal.prefs.formLayout(entityDef), workspaceLayout(entityDef), win.spec.takes);
  const laid = (hiddenHere: readonly string[], lockedHere: readonly string[] = []) => ({
    hidden: [...hiddenHere, ...(arranged.hidden ?? []), ...(win.spec.hidden ?? [])], order: arranged.order, groups: arranged.groups,
    locked: [...lockedHere, ...Object.keys(win.spec.readOnly ?? {})], unlocked: win.spec.takes,
  });
  const sectionsOf = (layout: ReturnType<typeof laid>) =>
    windowSections(win, formGroups(def, mode, layout).map((group) => group.key), mode, (key) => key);

  if (drawer.mode === 'create') {
    const hidden = drawer.hidden ?? [];
    // Opened from a place that says what the record is (a cell): those fields are shown, locked, and the title says so.
    const fromPlace = isPresetOpening(win.spec, drawer.preset);
    const shownLocked = fromPlace ? win.spec.lockedOnPreset ?? [] : [];
    const layout = laid(hidden.filter((key) => !shownLocked.includes(key)), shownLocked);
    const preset = { ...partDefaults(app, win, { entity: def.key, mode, draft: drawer.preset, opening: drawer.preset, typed: new Set() }), ...drawer.preset };
    const { sections, views } = sectionsOf(layout);
    return (
      <Drawer title={titleOf(app, win, { mode, preset: fromPlace, label: def.label, fallback: app.newLabel(entityDef) })} eyebrow={def.labelPlural} onClose={() => app.closeDrawer()} testId="drawer">
        <EntityForm
          {...form} mode="create" preset={preset} layout={layout} sections={sections} views={views}
          manyField={win.spec.many?.field} manyRequired={win.spec.many?.required}
          onSubmit={async (values, state) => {
            const problems = await saveCreation(app, entityDef, win, { values, state, input: input(state), origin: drawerTabs.origin(openedAt.current), label: gestureLabel(win.spec, 'create', app.gesture('create', entityDef).label) });
            if (problems) return problems;
            dirty.current = false;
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
  // The list windows of the pack stand for the plain lists of the same records.
  const windows = listWindowsOf(win.feature, entityDef, ws.store.schema());
  const everyChild = childLists(app, def).filter((child) => !windows.some((spec) => spec.entity === child.def.key && spec.parentField === child.field));
  // F-BUD-40: a record with a child grid: the pack names the list shown under the form itself (an order and its lines), not behind a tab.
  const detail = detailList(def, everyChild);
  const children = everyChild.filter((child) => child !== detail);
  const count = (child: { def: EntityDef; field: string }): number =>
    ws.store.table(child.def.key).find(child.field, record.id).filter((rec) => !ws.store.isHidden(child.def.key, rec.id)).length;
  // The tabs features plug in (dependencies, comments, history) come after the lists of what the record contains.
  const panels = Array.from(app.plugins.recordPanels.entries()).filter(([, panel]) => panel.applies?.(app, def.key) ?? true);
  const tabs = [
    { id: 'details', label: t('records.details') },
    ...windows.map((spec) => ({
      id: windowTab(spec.id), label: spec.label ?? ws.store.entityDef(spec.entity)?.labelPlural ?? spec.id,
      count: ws.store.table(spec.entity).find(spec.parentField, record.id).filter((rec) => !ws.store.isHidden(spec.entity, rec.id)).length,
    })),
    ...children.map((child) => ({
      id: `${child.def.key}.${child.field}`, count: count(child),
      label: child.def.key === def.key && typeof def.options?.subItemLabel === 'string' ? `${def.options.subItemLabel}s` : child.def.labelPlural,
    })),
    ...panels.map(([id, panel]) => ({ id: `panel:${id}`, label: t(panel.title), count: panel.count?.(app, def.key, record.id) })),
  ];
  const active = tabs.some((item) => item.id === tab) ? tab : 'details';
  const shownChild = children.find((child) => `${child.def.key}.${child.field}` === active);
  const shownPanel = panels.find(([id]) => `panel:${id}` === active)?.[1];
  const shownWindow = windows.find((spec) => windowTab(spec.id) === active);
  const container = containerField(def, app.projectEntity);
  // The fields a feature computes from other records (the amount of an order with lines): locked, the reason said.
  const locks = fieldLocksFor(app.plugins, app, def.key, record);
  const layout = laid(container ? [container] : [], [...Object.keys(locks), ...(win.spec.lockedOnEdit ?? [])]);
  const { sections, views } = sectionsOf(layout);
  // The window names itself as the pack words it ("Edit Activity"), the record it shows above; read only, the title says why.
  const named = win.spec.titles?.edit !== undefined || win.spec.titles?.view !== undefined;
  const title = recordTitle(def, record, ws.store);
  // A record listed in a list window of its parent leads back to it.
  const home = formsBack(app, entityDef, record);

  return (
    <Drawer
      title={shownWindow ? windowTitleOf(app, shownWindow, entityDef, record) : named ? titleOf(app, win, { mode, reason: readOnly.reason, label: title, fallback: title }) : title}
      eyebrow={named ? `${def.label} · ${title}` : `${def.label} · ${record.id}`} testId="drawer" wide={everyChild.length > 0 || panels.length > 0 || windows.length > 0}
      onClose={() => app.closeDrawer()}
      onPrevious={siblings.length > 1 ? () => step(-1) : undefined} onNext={siblings.length > 1 ? () => step(1) : undefined}
      previousDisabled={index <= 0} nextDisabled={index < 0 || index >= siblings.length - 1}
      actions={<>
        {home ? <IconButton icon="arrowUp" label={t('records.window.back', { title: home.title })} onClick={home.open} data-testid="drawer-back" /> : null}
        {listPolicy(def).canDelete && !readOnly.on
          ? <IconButton icon="trash" label={t('records.delete')} onClick={() => void app.run('record.delete', { args: { entity: def.key, ids: [record.id] } })} />
          : null}
      </>}
    >
      {tabs.length > 1 ? <Tabs tabs={tabs} active={active} onChange={setTab} label={def.label} panel="record-panel" class="drawer__tabs" /> : null}
      <div class="tabs__panel" {...(tabs.length > 1 ? tabPanel('record-panel', active) : {})}>
      {shownWindow ? <WindowList spec={shownWindow} parentDef={entityDef} parent={record} /> : shownPanel ? <shownPanel.component entity={def.key} id={record.id} /> : shownChild ? (
        <RecordList
          entity={shownChild.def.key} embedded testId={`children-${shownChild.def.key}`}
          scope={{ field: shownChild.field, id: record.id, preset: childPreset(shownChild.def, shownChild.field, def, record) }}
        />
      ) : (<>
        <EntityForm
          {...form} mode={mode} record={record} layout={layout} sections={sections} views={views}
          lockReason={(field: FieldDef) => locks[field.key] ?? win.spec.readOnly?.[field.key]}
          onSubmit={async (values, state) => {
            const problems = await saveEdit(app, entityDef, win, record, { values, state, input: input(state), label: gestureLabel(win.spec, 'edit', app.gesture('edit', entityDef).label) });
            if (problems) return problems;
            dirty.current = false;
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
      </div>
    </Drawer>
  );
}
