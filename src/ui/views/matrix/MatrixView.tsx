// A matrix view (F-SMX-01, F-SMX-02, F-SMX-04): the lines of a level as rows, fixed columns
// read on the records that own them, one column per type under the band of
// its stage, the cells in the mode chosen. It is redrawn when the workspace
// changes (R-SMX-15, R-SMX-16: nothing is ever stale). Every gesture of the
// grid - typing, paste, fill, Delete - is one use case and one history entry.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { menuLine } from '../../../application/commands';
import { setFamilyColor, setSheetDefaults, setStageColor, setTypeStage } from '../../../application/matrix/catalogue';
import { applyMatrixClear, keepRecords, planMatrixClear, type MatrixClearPlan } from '../../../application/matrix/clear';
import { initialMatrixState, matrixContext, type MatrixContext } from '../../../application/matrix/context';
import { applyEntries, lineValues, type MatrixTarget } from '../../../application/matrix/edits';
import { massSelection, type MassPick } from '../../../application/matrix/mass';
import { buildMatrix, knownTypeColumns, type MatrixRow } from '../../../application/matrix/model';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { layoutWithout } from '../../../domain/matrix/columns';
import type { MassSelection } from '../../../domain/matrix/mass';
import { openAction } from '../../../domain/matrix/menus';
import { matrixRefusal } from '../../../domain/matrix/messages';
import { chooseMode, chooseSubItems, modeByKey, modeLabel } from '../../../domain/matrix/modes';
import { hasStage, infoText, readMatrixState, stageNote, withoutStage, withStage, writeMatrixState, type MatrixState } from '../../../domain/matrix/view-state';
import { statusContext } from '../../../domain/work/model';
import { doneStatus } from '../../../domain/work/status';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, ROW_HEIGHTS, type EditAnswer, type EditBatch, type GridApi, type GridViewState } from '../../kit/grid';
import { MenuButton } from '../../kit/Menu';
import { Segmented, Toggle } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import type { ViewProps } from '../../shell/plugins';
import { useGridViews } from '../records/GridViews';
import { BatchDialog } from './BatchDialog';
import { fixedId, matrixColumns, matrixWords, subId, TOTAL_ID, typeId } from './columns';
import { ColumnChooser, NotesDialog, ValuePrompt, type PromptProps } from './dialogs';
import { MassUpdateDialog } from './MassUpdateDialog';
import { cellFacts, cellMenu, cellScope, headerMenu, MX, nounsOf, packMenu, withLine } from './menus';
import { scheduleShow } from './show';

type Open =
  | { kind: 'chooser' } | { kind: 'notes' } | { kind: 'prompt'; props: Omit<PromptProps, 'onClose'> }
  | { kind: 'mass'; selection: Extract<MassSelection, { ok: true }> } | { kind: 'batch'; typeId?: string; rowIds: string[] };

const columnOf = (target: MatrixTarget): string =>
  (target.kind === 'fixed' ? fixedId(target.code) : target.kind === 'item' ? typeId(target.typeId) : target.kind === 'sub' ? subId(target.typeId, target.title) : TOTAL_ID);

export function MatrixView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const version = useDataVersion();
  const ctx = useMemo(() => matrixContext(app.ws, view), [version, view.id]);
  if (!ctx) return <EmptyState title={view.label} text={app.t('matrix.noConfig')} />;
  return <Matrix ctx={ctx} label={view.label} projectId={projectId} version={version} />;
}

function Matrix({ ctx, label, projectId, version }: { ctx: MatrixContext; label: string; projectId: string; version: number }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const { options, sheet, work, level } = ctx;
  const words = useMemo(() => matrixWords(app), [app]);
  const subWord = t('matrix.words.subItems');
  const readOnly = ws.store.readOnly();
  const [open, setOpen] = useState<Open | null>(null);
  const api = useRef<GridApi | null>(null);
  const activeRow = useRef<string | null>(null);
  const activeCell = useRef<{ rowId: string; columnId: string } | null>(null);

  // Every column a saved view may name, whatever the mode, the rows and the hidden stages.
  const known = useMemo(() => knownTypeColumns(ctx), [ctx]);
  const allIds = useMemo(() => [
    ...options.columns.map((column) => fixedId(column.code)), TOTAL_ID,
    ...known.flatMap((type) => [typeId(type.typeId), ...type.subTitles.map((title) => subId(type.typeId, title))]),
  ], [known, options]);
  const stageRecs = work.options.stages ? work.reader.table(work.options.stages.entity).all() : [];
  const gridViews = useGridViews(`matrix:${sheet.id}`, allIds, (id) => id.replace(/^[fts]:/, ''));
  // C-DAT-03, C-DAT-09..11, C-DAT-20..26: a view the user never arranged starts from the settings of the pack.
  const firstState = useMemo(() => initialMatrixState(ctx), [ctx, version]);
  // R-SMX-79, R-SMX-82..84: the state the view carries, read for the workspace of today.
  const read = readMatrixState(gridViews.state.extra?.matrix ?? firstState, options, sheet, stageRecs.map((stage) => stage.id), subWord);
  const state = read.state;
  const stateKey = JSON.stringify({ ...state, notes: '' });
  const setState = (next: MatrixState): void => {
    const written = writeMatrixState(next, options, sheet);
    const { matrix: _old, ...rest } = gridViews.state.extra ?? {};
    const extra = Object.keys(written).length > 0 ? { ...rest, matrix: written } : rest;
    const { extra: _extra, ...grid } = gridViews.state;
    gridViews.onChange((Object.keys(extra).length > 0 ? { ...grid, extra } : grid) as GridViewState);
  };

  const model = useMemo(() => buildMatrix(ctx, state, words, { projectId, emptyTypes: true }), [ctx, version, stateKey, projectId]);
  const built = useMemo(() => matrixColumns(app, model, words), [model, readOnly.on]);
  const hasTypes = model.allTypes.length > 0;
  // What the commands act upon (menus, palette, shortcuts) is the item of the active cell: told when the cell moves and when the data change.
  const publish = (): void => {
    const cell = activeCell.current;
    const selection = cell ? cellScope(model, built.targetOf(cell.columnId, cell.rowId), cell.rowId).selection : undefined;
    const now = app.ui.get().selection ?? null;
    if ((selection?.entity ?? '') !== (now?.entity ?? '') || (selection?.ids[0] ?? '') !== (now?.ids[0] ?? '') || (now?.ids.length ?? 0) > 1) app.ui.set({ selection: selection ?? null });
  };
  useLayoutEffect(publish, [model, built]);
  useLayoutEffect(() => () => { if (app.ui.get().selection?.entity === work.options.item.entity) app.ui.set({ selection: null }); }, []);
  // F-PLN-56: an item another view asked to show: its cell is selected; a row filtered out or a column hidden is said.
  const [shown, setShown] = useState(scheduleShow.get());
  useEffect(() => scheduleShow.subscribe(() => setShown(scheduleShow.get())), []);
  const wanted = shown && shown.sheet === sheet.id && (state.scope === 'all' || shown.projectId === projectId) ? shown : null;
  const wantedCell = useMemo(() => {
    if (!wanted) return null;
    const own = wanted.subTitle !== undefined && model.subItems ? subId(wanted.typeId, wanted.subTitle) : undefined;
    const columnId = own && built.columns.some((column) => column.id === own) ? own : typeId(wanted.typeId);
    const missing = (what: 'row' | 'column'): void => {
      const key = what === 'column' ? 'matrix.show.columnHidden' : model.rows.some((row) => row.id === wanted.rowId) ? 'matrix.show.rowHidden' : 'matrix.show.notShown';
      void notifier.inform(t(key, { sheet: label }), { level: 'warning' });
    };
    return { rowId: wanted.rowId, columnId, token: wanted.token, onMissing: missing };
  }, [wanted?.token, built]);
  // Answered once: coming back to this view later selects nothing by itself.
  useEffect(() => { if (wanted && scheduleShow.get()?.token === wanted.token) scheduleShow.set(null); }, [wanted?.token]);
  const stageName = (id: string): string => model.stages.find((stage) => stage.id === id)?.name ?? id;
  const say = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): string | undefined =>
    (result.ok || !result.refusal ? undefined : app.say(result.refusal));
  const undo = { label: t('shell.undo'), run: () => void app.run('core.undo') };

  /** ONE gesture of the grid = one use case = one history entry; refused cells come back with their reason (R-SMX-41, R-SMX-60). */
  const edit = (batch: EditBatch<MatrixRow>): EditAnswer => {
    const cells = batch.edits.map((cell) => ({ cell, target: built.targetOf(cell.columnId, cell.rowId) })).filter((entry) => entry.target !== undefined);
    const gesture = { label: cells.length === 1 ? t('matrix.gesture.change', { view: label }) : t('matrix.gesture.changes', { count: cells.length, view: label }) };
    // R-SMX-63..67: Delete is decided by what each cell showed; removing records is asked once. A cell (or a block)
    // emptied by typing is the same gesture as Delete when it aims at a record (Smx_Delete.TryHandleClear).
    const cleared = batch.kind === 'clear' || batch.kind === 'cut' || cells.every((entry) => String(entry.cell.value ?? '').trim() === '');
    const plan = cleared ? planMatrixClear(model, cells.map((entry) => entry.target!), true) : undefined;
    if (plan && (batch.kind === 'clear' || batch.kind === 'cut' || plan.plan.question !== '' || plan.plan.failures.length > 0)) {
      const run = (chosen: MatrixClearPlan): EditAnswer => {
        const done = applyMatrixClear(model, chosen, { label: t('matrix.gesture.delete', { view: label }) }, words);
        if (done.failures.length > 0) void notifier.report(t('matrix.menu.delete'), [t('matrix.delete.failures'), ...done.failures.map((failure) => `${failure.label}: ${failure.reason}`)].join('\n'));
        else if (done.deleted > 0) notifier.note(t('matrix.delete.done', { deleted: done.deleted, cleared: done.cleared }), { action: undo });
        return { refusals: done.refusals.map((refused) => ({ rowId: refused.target.rowId, columnId: columnOf(refused.target), reason: app.say(refused.refusal) })) };
      };
      if (plan.plan.question === '') return run(plan);
      const others = plan.plan.cleared.length + plan.blanks.length;
      if (others === 0) {
        void notifier.confirm(plan.plan.question, { title: t('matrix.menu.delete'), destructive: true, yes: t('matrix.menu.delete'), no: t('kit.cancel') }).then((yes) => (yes ? void run(plan) : undefined));
        return;
      }
      // R-SMX-66: the selection also holds cells to empty: delete AND empty, empty only (the records stay), or nothing.
      const mixed = t('matrix.delete.mixed', { cells: others, records: plan.plan.items.length + plan.plan.subItems.length });
      void notifier.ask(mixed, { title: t('matrix.menu.delete'), destructive: true, yes: t('matrix.delete.mixed.all'), no: t('matrix.delete.mixed.keep'), cancel: true, default: 'cancel' }).then((answer) => {
        if (answer === 'yes') run(plan);
        else if (answer === 'no') run(keepRecords(plan));
      });
      return;
    }
    const report = applyEntries(ctx, cells.map((entry) => ({ target: entry.target!, value: entry.cell.value })), { mode: model.mode.key, words, monthFirst: app.formats().monthFirst, gesture });
    // R-SMX-49: one locked cost cell alone offers the tool that changes it: the spread of the item, else its form.
    const locked = report.refusals.length === 1 && cells.length === 1 ? report.refusals[0]!.refusal : undefined;
    const tool = locked?.params?.tool;
    if (locked && (tool === 'spread' || tool === 'form') && typeof locked.params?.item === 'string' && !readOnly.on) {
      const itemId = locked.params.item;
      const question = `${app.say(locked).replace(t('matrix.nothingChanged'), '').trim()} ${t(tool === 'spread' ? 'matrix.cost.adjustSpread' : 'matrix.cost.openItem', { ...nounsOf(model) })}`;
      void notifier.confirm(question, { title: label }).then((yes) => {
        if (!yes) return;
        if (tool === 'spread' && app.state('budget.spread', { selection: { entity: work.options.item.entity, ids: [itemId] } }).enabled) void app.run('budget.spread', { selection: { entity: work.options.item.entity, ids: [itemId] }, args: { total: cells[0]!.cell.value } });
        else app.openRecord(work.options.item.entity, itemId);
      });
      return { refusals: [] };
    }
    if (report.written > 1) notifier.note(`${t('matrix.written', { count: report.written })}${report.created > 0 ? ` ${t('matrix.created', { count: report.created })}` : ''}`, { action: undo });
    return { refusals: report.refusals.map((refused) => ({ rowId: refused.target.rowId, columnId: columnOf(refused.target), reason: app.say(refused.refusal) })) };
  };

  /** R-SMX-90: the form of what a cell holds, or the creation of what it lacks. */
  const openCell = (target: MatrixTarget | undefined, rowId: string): void => {
    const row = model.rows.find((candidate) => candidate.id === rowId);
    if (!row) return;
    const sub = work.options.subItems;
    const item = target && (target.kind === 'item' || target.kind === 'sub') ? model.item(rowId, target.typeId) : undefined;
    switch (openAction(cellFacts(model, target, readOnly.on))) {
      case 'editItem': return app.openRecord(work.options.item.entity, item!.id);
      case 'newItem': {
        const preset = { ...lineValues(ctx, row.record), ...(work.options.item.fields.type && target?.kind === 'item' ? { [work.options.item.fields.type]: target.typeId } : {}) };
        return app.openCreate(work.options.item.entity, preset, Object.keys(preset));
      }
      case 'editSubItem': return target?.kind === 'sub' ? app.openRecord(sub!.entity, model.subItem(rowId, target.typeId, target.title)!.id) : undefined;
      case 'addSubItem': return target?.kind === 'sub' && sub && item ? app.openCreate(sub.entity, { [sub.fields.parent]: item.id, [sub.fields.title]: target.title }, [sub.fields.parent]) : undefined;
      case 'needsItem': return notifier.note(t('matrix.open.needsItem'), { level: 'warning' });
      case 'totalNote': return notifier.note(t('matrix.open.totalNote'));
      case 'readOnly': return notifier.note(t('readOnly.banner', { reason: readOnly.reason ?? '' }), { level: 'warning' });
      default: return app.openRecord(level.entity, rowId);
    }
  };

  /** F-SCH-10: Close {item} from the menu of its cell: its "done" status written as if typed, with every cascade of the store, in one gesture. */
  const closeItem = (target: MatrixTarget): void => {
    const done = doneStatus(statusContext(work));
    const dates = options.modes.find((mode) => mode.kind === 'end');
    if (!done || !dates) return;
    const nouns = nounsOf(model);
    const report = applyEntries(ctx, [{ target, value: done }], { mode: dates.key, words, monthFirst: app.formats().monthFirst, gesture: { label: t('matrix.gesture.close', { ...nouns }) } });
    const refused = report.refusals[0];
    notifier.note(refused ? app.say(refused.refusal) : t('matrix.closed', { ...nouns }), refused ? { level: 'warning' } : { action: undo });
  };

  /** R-SMX-68, R-SMX-69: Mass Update on the cells selected in the grid. */
  const massUpdate = (): void => {
    const picks: MassPick[] = [];
    const rows = new Set<string>();
    for (const cell of api.current?.selectedCells?.() ?? []) {
      const target = built.targetOf(cell.columnId, cell.rowId);
      if (cell.wholeRow) {
        if (!rows.has(cell.rowId)) picks.push({ rowId: cell.rowId, kind: 'row' });
        rows.add(cell.rowId);
      } else if (target?.kind === 'fixed' || target?.kind === 'total') picks.push({ rowId: cell.rowId, kind: target.kind });
      else if (target?.kind === 'item') picks.push({ rowId: cell.rowId, kind: 'item', typeId: target.typeId });
      else if (target?.kind === 'sub') picks.push({ rowId: cell.rowId, kind: 'subItem', typeId: target.typeId, title: target.title });
    }
    const selection = massSelection(model, picks);
    if (selection.ok) return setOpen({ kind: 'mass', selection });
    const code = ({ NOTHING: 'MX_MASS_NOTHING', ALL_HIDDEN: 'MX_MASS_ALL_HIDDEN', MIXED: 'MX_MASS_MIXED', ROOT_ROWS: 'MX_MASS_ROOT_ROWS', NO_ID: 'MX_MASS_NO_ID', NO_SUB_ITEM: 'MX_MASS_NO_SUB_ITEM' } as const)[selection.code];
    void notifier.inform(app.say(matrixRefusal(code, { kinds: (selection.kinds ?? []).join(', '), count: selection.empty })), { title: t('matrix.mass.title'), level: 'warning' });
  };

  const toggleStage = (id: string, hide: boolean): void => {
    setState({ ...state, hiddenStages: hide ? withStage(state.hiddenStages, id) : withoutStage(state.hiddenStages, id) });
    notifier.note(stageNote(t(hide ? 'matrix.stages.hidden' : 'matrix.stages.shown'), stageName(id), label));
  };
  /** R-SMX-81: every stage back, and said. */
  const showAllStages = (): void => {
    setState({ ...state, hiddenStages: [] });
    notifier.note(t('matrix.stages.allShown', { sheet: label }));
  };
  const promptColor = (title: string, value: string, save: (color: string) => string | undefined): void =>
    setOpen({ kind: 'prompt', props: { title, help: t('matrix.stages.colorHelp'), value, onSave: save } });

  /** R-SMX-88: the gestures of a header menu. */
  const runHeader = (id: string, columnId: string): void => {
    const [action, arg] = id.replace(MX, '').split(':') as [string, string | undefined];
    const target = built.targetOf(columnId, activeRow.current ?? '');
    const type = target && (target.kind === 'item' || target.kind === 'sub') ? model.allTypes.find((candidate) => candidate.typeId === target.typeId) : undefined;
    if (action === 'chooseColumns') setOpen({ kind: 'chooser' });
    else if (action === 'hideColumn' && target?.kind === 'fixed') setState({ ...state, layout: layoutWithout(options, sheet, state.layout, target.code) });
    else if (action === 'hideStage' && type?.stage) toggleStage(type.stage.id, true);
    else if (action === 'showStage' && arg) toggleStage(arg, false);
    else if (action === 'showAllStages') showAllStages();
    else if (action === 'changeColor' && target?.kind === 'fixed') {
      const family = options.families.find((candidate) => candidate.key === options.columns.find((column) => column.code === target.code)?.family);
      if (family) promptColor(t('matrix.columns.familyTitle'), family.color ?? options.defaultColor, (color) => say(setFamilyColor(ctx, family.key, color, { label: t('matrix.gesture.familyColor') })));
    } else if (action === 'changeColor' && type?.stage) {
      const stage = type.stage;
      promptColor(t('matrix.stages.colorTitle'), stage.color ?? '', (color) => say(setStageColor(ctx, stage.id, color, { label: t('matrix.gesture.stageColor') })));
    } else if (action === 'changeStage' && type) {
      setOpen({ kind: 'prompt', props: {
        title: t('matrix.type.stageTitle'), value: type.stage?.id ?? '',
        choices: [{ value: '', label: t('matrix.type.noStage') }, ...model.stages.map((stage) => ({ value: stage.id, label: stage.name }))],
        onSave: (stage) => say(setTypeStage(ctx, type.typeId, stage, { label: t('matrix.gesture.typeStage') })),
      } });
    } else if (action === 'addItem' && type) {
      // On a sheet of lines the items are added for several lines at once; on a sheet of roots, by the form of the row.
      if (ctx.root) openCell({ kind: 'item', rowId: activeRow.current ?? '', typeId: type.typeId }, activeRow.current ?? '');
      // F-SCH-35 (Smx_HeaderMenu: RunWizard("", m_groupId, type)): only the line of the remembered row is ticked.
      else setOpen({ kind: 'batch', typeId: type.typeId, rowIds: activeRow.current && model.rows.some((row) => row.id === activeRow.current) ? [activeRow.current] : [] });
    } else if (action === 'addSubItem' && type && activeRow.current) {
      const sub = work.options.subItems;
      const item = model.item(activeRow.current, type.typeId);
      if (sub && item) app.openCreate(sub.entity, { [sub.fields.parent]: item.id, ...(target?.kind === 'sub' ? { [sub.fields.title]: target.title } : {}) }, [sub.fields.parent]);
    }
  };

  const hiddenNames = state.hiddenStages.map(stageName);
  const info = [
    infoText(
      { view: t('matrix.info.view'), modified: t('matrix.info.modified'), hidden: t('matrix.info.hidden'), standard: t('matrix.info.standard'), showing: t('matrix.info.showing') },
      modeLabel(options.modes, model.mode, model.subItems, t('matrix.info.showing'), subWord), gridViews.name, gridViews.modified, hiddenNames, model.subItems,
    ),
    model.orphans > 0 ? t('matrix.info.orphans', { count: model.orphans }) : '',
    // R-SMX-79: what the view names and the workspace no longer has is ignored, and said.
    read.droppedColumns.length + read.droppedStages.length > 0 ? t('matrix.info.dropped', { list: [...read.droppedColumns, ...read.droppedStages].join(', ') }) : '',
  ].filter((part) => part !== '').join(' - ');

  return (
    <section class="matrix" data-testid={`matrix-${sheet.id}`} aria-label={label}>
      <div class="matrix__bar" role="toolbar" aria-label={label}>
        {hasTypes && options.modes.length > 1 ? (
          <Segmented
            label={t('matrix.mode')} value={model.mode.key} options={options.modes.map((mode) => ({ value: mode.key, label: mode.label }))}
            // R-SMX-27: a mode that excludes the sub-item columns turns them off, and says so.
            onChange={(key) => {
              const next = chooseMode(options.modes, key, state.subItems);
              setState({ ...state, mode: next.mode, subItems: next.subItems });
              if (next.subItemsTurnedOff) notifier.note(t('matrix.mode.subItemsOff', { mode: modeByKey(options.modes, next.mode).label, subItems: subWord }), { level: 'warning' });
            }}
          />
        ) : null}
        {model.mode.legend ? <span class="muted" data-testid="matrix-legend">{model.mode.legend}</span> : null}
        {hasTypes && work.options.subItems ? (
          <Toggle label={subWord} checked={model.subItems} onChange={(on) => setState({ ...state, ...chooseSubItems(options.modes, state.mode, on) })} />
        ) : null}
        {model.stages.length > 0 ? (
          <MenuButton
            label={t('matrix.stages')} text={t('matrix.stages')} size="sm" testId="matrix-stages"
            items={() => [
              menuLine('all', t('matrix.stages.showAll'), state.hiddenStages.length > 0 ? true : t('matrix.stages.allShown')),
              { kind: 'separator' },
              ...model.stages.map((stage) => ({ kind: 'command' as const, id: stage.id, label: t(hasStage(state.hiddenStages, stage.id) ? 'matrix.stages.show' : 'matrix.stages.hide', { stage: stage.name }), enabled: true })),
            ]}
            onRun={(id) => (id === 'all' ? showAllStages() : toggleStage(id, !hasStage(state.hiddenStages, id)))}
          />
        ) : null}
        <Button size="sm" onClick={() => setOpen({ kind: 'chooser' })} data-testid="matrix-columns">{t('matrix.columns')}</Button>
        <Segmented
          label={t('matrix.scope')} value={state.scope}
          options={[{ value: 'project', label: t('matrix.scope.project') }, { value: 'all', label: t('matrix.scope.all') }]}
          onChange={(scope) => setState({ ...state, scope })}
        />
        <div class="matrix__end">
          <Button
            size="sm" icon="plus" disabled={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false} data-testid="matrix-add-line"
            onClick={() => app.openCreate(level.entity, level.parentField ? { [level.parentField]: projectId } : {}, level.parentField ? [level.parentField] : [])}
          >{t('matrix.addLine', { line: nounsOf(model).line })}</Button>
          <Button size="sm" onClick={() => setOpen({ kind: 'notes' })} pressed={state.notes !== ''} data-testid="matrix-notes-open">{t('matrix.notes')}</Button>
          <Button size="sm" disabled={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false} onClick={massUpdate} data-testid="matrix-mass-open">{t('matrix.menu.mass')}</Button>
          {gridViews.switcher}
        </div>
      </div>
      <div class="matrix__info" data-testid="matrix-info" aria-live="polite">{info}</div>
      <div class="matrix__grid">
        <DataGrid<MatrixRow>
          columns={built.columns} rows={model.rows} rowId={(row) => row.id} label={label} frozenCount={built.frozenCount} testId={`grid-matrix-${sheet.id}`}
          rowHeight={ROW_HEIGHTS[app.personal.prefs.density()]}
          viewState={gridViews.state} onViewStateChange={gridViews.onChange}
          onEdit={edit} format={built.format} today={model.today}
          onApi={(next) => { if (next) api.current = next; }}
          activeCell={wantedCell}
          onSelectionChange={(_ids, active) => { if (active) activeRow.current = active; }}
          // F-PLN-01, F-PLN-04: the item of the active cell is what "From Selected Date" starts from (toolbar, palette, shortcuts).
          onActiveCellChange={(rowId, columnId) => { activeCell.current = rowId && columnId ? { rowId, columnId } : null; publish(); }}
          onOpenRow={(row) => {
            const cell = api.current?.selectedCells?.()[0];
            openCell(cell && cell.rowId === row.id ? built.targetOf(cell.columnId, row.id) : undefined, row.id);
          }}
          menuItems={(target) => {
            const cell = target.columnId && target.rowIds[0] ? built.targetOf(target.columnId, target.rowIds[0]) : undefined;
            // R-SMX-86: the gestures of the cell, what the pack adds from the other features (judged on the item of the cell), then the grid's.
            const added = packMenu(app, model, withLine(model, cellScope(model, cell, target.rowIds[0] ?? null), target.rowIds[0] ?? null), cell);
            return [...cellMenu(app, model, cell, readOnly.on), ...(added.length > 0 ? [{ kind: 'separator' as const }, ...added] : []), { kind: 'separator' }, ...app.menu([...GRID_MENU_IDS])];
          }}
          onMenuRun={(id, target) => {
            const rowId = target.rowIds[0] ?? '';
            const cell = target.columnId ? built.targetOf(target.columnId, rowId) : undefined;
            if (!id.startsWith(MX)) return void app.run(id, options.menu.includes(id) ? withLine(model, cellScope(model, cell, rowId), rowId) : undefined);
            const action = id.slice(MX.length);
            if (action === 'massUpdate') massUpdate();
            else if (action === 'delete') api.current?.run('clear');
            else if (action === 'openLine') app.openRecord(level.entity, rowId);
            else if (action === 'closeItem' && cell?.kind === 'item') closeItem(cell);
            else if (action === 'openItem' && cell && cell.kind !== 'fixed' && cell.kind !== 'total') openCell({ kind: 'item', rowId, typeId: cell.typeId }, rowId);
            else openCell(cell, rowId);
          }}
          menuHeader={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
          headerMenuItems={(columnId) => headerMenu(app, columnId, built.targetOf(columnId, activeRow.current ?? ''), { model, hiddenStages: state.hiddenStages, activeRowId: activeRow.current, readOnly: readOnly.on })}
          onHeaderMenuRun={runHeader}
          onExport={(table, format) => notifier.note(t('records.exported', { file: exportTable(app.env, table, format, { csv: csvOptionsFor(ws.config.pack().locale) }) }))}
          emptyText={t('matrix.empty')}
        />
      </div>
      {open?.kind === 'chooser' ? (
        <ColumnChooser
          options={options} sheet={sheet} layout={state.layout} readOnly={readOnly.on} onClose={() => setOpen(null)}
          onApply={(layout) => { setState({ ...state, layout }); setOpen(null); }}
          onDefault={(codes) => {
            const refused = say(setSheetDefaults(ctx, codes, { label: t('matrix.gesture.defaults') }));
            notifier.note(refused ?? t('matrix.columns.defaultSaved'), refused ? { level: 'warning' } : { action: undo });
            if (!refused) { setState({ ...state, layout: [] }); setOpen(null); }
          }}
        />
      ) : null}
      {open?.kind === 'notes' ? <NotesDialog notes={state.notes} onClose={() => setOpen(null)} onSave={(notes) => { setState({ ...state, notes }); setOpen(null); }} /> : null}
      {open?.kind === 'prompt' ? <ValuePrompt {...open.props} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'mass' ? <MassUpdateDialog model={model} selection={open.selection} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'batch' ? <BatchDialog model={model} rowIds={open.rowIds} rootId={projectId} typeId={open.typeId} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
