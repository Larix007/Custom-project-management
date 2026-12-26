// A pivot view with a time axis (F-BUD-01, F-BUD-03..16, F-BUD-22..25): the
// lines of a ledger as a tree of rows the pack orders, one column per period,
// one scenario or several side by side. It is drawn again whenever the
// workspace changes (R-BUD-79: nothing is ever stale, there is no Refresh).
// Every gesture of the grid — an amount typed, a block pasted, filled or
// cleared — is ONE use case and ONE entry of the history (R-BUD-77); a cell
// that takes nothing says why (R-BUD-69).
import type { JSX } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { monthText } from '../../../application/budget/context';
import { corrections, correctionText } from '../../../application/budget/corrections';
import { deleteLine, lineEntries, type EntryAnswers } from '../../../application/budget/entries';
import { cellExtension, entryOpenedInExtension, openedInExtension, typedInExtensions } from '../../../application/budget/extensions';
import { cellList, cellOpening, rowRecord, type CellList } from '../../../application/budget/pivot-cell';
import { entryDetails, entryList } from '../../../application/budget/pivot-entries';
import { editReport, gestureLabel, planCellEdits, reasonPrompt, writeCellEdits, type CellSkip, type EditAnswers, type EditPlan, type EditResult } from '../../../application/budget/pivot-edit';
import { buildPivot, cellName, lockText, pivotDefaults, type PivotModel, type PivotRow } from '../../../application/budget/pivot-model';
import { filterLines, pivotNotice } from '../../../application/budget/pivot-summary';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { barRows, type PivotAction } from '../../../domain/budget/pivot-menu';
import { shiftPeriod, toggled, writePivotState, type PivotOptions, type PivotState } from '../../../domain/budget/pivot-state';
import { cutSummary } from '../../../domain/budget/pivot-text';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, ROW_HEIGHTS, type CellRefusal, type EditAnswer, type EditBatch, type GridApi, type GridViewState } from '../../kit/grid';
import { Segmented } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import type { ViewProps } from '../../shell/plugins';
import { useGridViews } from '../records/GridViews';
import { offerClosing } from './commands';
import { actionLabel, cellMenu, menuFacts, readMenuId, reasonText } from './pivot-actions';
import { cellClassOf, LABEL_ID, pivotColumns, rowClassOf, TOTAL_ID } from './pivot-columns';
import { CellListDialog, ReasonDialog } from './PivotDialogs';
import { PivotFilters } from './PivotFilters';
import { budgetDialogs, servicesOf } from './state';

type Open = { kind: 'filters' } | { kind: 'reason'; prompt: string; answer(reason: string | null): void } | { kind: 'list'; list: CellList; entries?: boolean };

/** Positions enough for any period: the ids a saved view may name (its widths), whatever the months shown. */
const KNOWN_IDS = [LABEL_ID, TOTAL_ID, ...Array.from({ length: 720 }, (_value, index) => `c${index}`)];
const SUMMARY_MAX = 240;

const PIVOT_OUTLINE = { depth: (row: PivotRow): number => row.indent };

export function PivotView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const version = useDataVersion();
  const services = useMemo(() => servicesOf(app), [app, app.locale]);
  const options = (view.options ?? {}) as PivotOptions;
  const gridViews = useGridViews(`pivot:${view.id}`, KNOWN_IDS);
  const raw = gridViews.state.extra?.pivot;
  const model = useMemo(() => (projectId ? buildPivot(services, options, raw, projectId) : undefined), [services, version, JSON.stringify(raw ?? null), projectId, view.id]);
  if (!model) return <EmptyState title={view.label} text={app.t('budget.pivot.noConfig')} />;
  const setState = (next: PivotState): void => {
    const written = writePivotState(next, pivotDefaults(model.ctx, options));
    const { pivot: _old, ...rest } = gridViews.state.extra ?? {};
    const extra = Object.keys(written).length > 0 ? { ...rest, pivot: written } : rest;
    const { extra: _extra, ...grid } = gridViews.state;
    gridViews.onChange((Object.keys(extra).length > 0 ? { ...grid, extra } : grid) as GridViewState);
  };
  return <Pivot model={model} label={view.label} setState={setState} gridViews={gridViews} />;
}

function Pivot({ model, label, setState, gridViews }: { model: PivotModel; label: string; setState(next: PivotState): void; gridViews: ReturnType<typeof useGridViews> }): JSX.Element {
  const app = useApp();
  const { t, notifier } = app;
  const services = useMemo(() => servicesOf(app), [app, app.locale]);
  const { state, projectId, ctx } = model;
  const [open, setOpen] = useState<Open | null>(null);
  const [barKey, setBarKey] = useState('');
  const api = useRef<GridApi | null>(null);
  const active = useRef<{ rowId: string; columnId: string } | null>(null);
  const undo = { label: t('shell.undo'), run: () => void app.run('core.undo') };
  const fold = (node: string): void => setState({ ...state, collapsed: toggled(state.collapsed, node) });
  const built = useMemo(() => pivotColumns(app, services, model, fold), [model]);
  const rowOf = (rowId: string | undefined): PivotRow | undefined => model.rows.find((row) => row.id === rowId);
  const locked = model.readOnly ? t('readOnly.banner', { reason: app.ws.store.readOnly().reason ?? '' }) : model.display?.converted ? model.display.readOnlyText : '';

  const askReason = (prompt: string): Promise<string | null> => new Promise((resolve) => setOpen({ kind: 'reason', prompt, answer: (reason) => { setOpen(null); resolve(reason); } }));
  const showList = (row: PivotRow, index: number | null): void => setOpen({ kind: 'list', list: cellList(services, model, row, index) });
  const openRecord = (target: { entity: string; id: string } | null): void => { if (target) app.openRecord(target.entity, target.id); };
  const openEntry = async (row: PivotRow | undefined, index: number, create = false): Promise<void> => {
    // R-BUD-24: the closing of the previous month is offered before an amount is entered.
    await offerClosing(app);
    const month = model.columns[index]?.kind === 'month' ? model.columns[index]!.start ?? '' : '';
    const typed = row?.role === 'direct' && row.dims && row.scenario && (row.nature === 'actual' || row.nature === 'plain');
    budgetDialogs.set({ entry: { projectId, ...(typed ? { preset: { scenario: row.scenario!, dims: row.dims!, month } } : {}), ...(create ? { create: true } : {}) } });
  };

  /** What a gesture did: a note with the way back, or the report of the cells left out, grouped by reason (R-BUD-77). */
  const tell = (result: EditResult): void => {
    if (result.refused) return void notifier.inform(result.refused, { title: label, level: 'warning' });
    if (result.skipped.length === 0) return notifier.note(t('budget.pivot.written', { count: result.written }), { action: undo });
    void notifier.report(label, editReport(services, result));
  };
  /** The questions a plan asks, then its writing: one reason for every closed month, each line under open orders once. */
  const runAsked = async (plan: EditPlan): Promise<void> => {
    if (plan.confirm && !(await notifier.confirm(plan.confirm, { title: label }))) return;
    const answers: EditAnswers = { orders: {} };
    for (const order of plan.orders) answers.orders![order.line] = await notifier.confirm(order.label, { title: t('budget.order.under.title') });
    if (plan.closed.length > 0) {
      const reason = await askReason(reasonPrompt(services, plan.closed, plan.changes));
      if (reason === null) return;
      answers.reason = reason;
    }
    tell(writeCellEdits(services, plan, answers, gestureLabel(services, label, plan.typed.length + plan.computed.length)));
  };

  /** ONE gesture of the grid = one plan = one history entry; the cells left out come back with their reason. */
  const edit = (batch: EditBatch<PivotRow>): EditAnswer => {
    const typed = batch.edits.map((cell) => ({ rowId: cell.rowId, column: built.indexOf(cell.columnId), value: typeof cell.value === 'number' ? cell.value : null })).filter((cell) => cell.column >= 0);
    // The cells another feature owns (a total typed, the draft of the snapshot) are handed to it; it writes, asks or refuses them itself.
    const handed = typedInExtensions(services, model, typed);
    const theirs = handed.refusals.map((refusal) => ({ rowId: refusal.rowId, columnId: built.ids[refusal.column + 1] ?? '', reason: refusal.reason }));
    const inputs = handed.rest;
    const refusalOf = (cell: { rowId: string; column: number; reason: string }): CellRefusal => ({ rowId: cell.rowId, columnId: built.ids[cell.column + 1] ?? '', reason: cell.reason });
    const left: CellSkip[] = handed.left.map((cell) => ({ rowId: cell.rowId, column: cell.column, code: 'total', reason: cell.reason }));
    /** What was written and what was left out, in the words of the report of the pivot (R-BUD-77). */
    const told = (written: number, skipped: readonly CellSkip[]): EditAnswer => (skipped.length === 0 ? { refusals: theirs }
      : { refusals: [...theirs, ...skipped.map(refusalOf)], ...(theirs.length === 0 ? { report: editReport(services, { written, skipped: [...skipped] }) } : {}) });
    if (inputs.length === 0) return handed.answered ? { refusals: theirs, asked: true } : told(0, left);
    const all = (reason: string): EditAnswer => ({ refusals: [...theirs, ...inputs.map((cell) => ({ rowId: cell.rowId, columnId: built.ids[cell.column + 1] ?? '', reason }))] });
    // A gesture another feature refuses writes nothing at all (Tracker: a subtotal is typed alone, the baseline is pasted on its rows alone).
    if (theirs.length > 0) return all(theirs[0]!.reason);
    const planned = planCellEdits(services, model, inputs);
    if (planned.kind === 'refused') {
      const offer = planned.offer;
      if (!offer) return all(planned.message);
      // R-BUD-43: a month of the computed scenario that cannot be typed offers where it is changed.
      void notifier.confirm(`${planned.message}\n\n${offer.question}`, { title: label }).then((yes) => {
        if (!yes) return;
        const row = rowOf(inputs[0]?.rowId);
        if (offer.kind === 'item') openRecord(row ? rowRecord(model, row, 'item') : null);
        else if (row) showList(row, offer.column);
      });
      return { refusals: theirs, asked: true };
    }
    const { plan } = planned;
    plan.skipped.unshift(...left);
    if (plan.confirm || plan.orders.length > 0 || plan.closed.length > 0) {
      void runAsked(plan);
      return { refusals: theirs, asked: true };
    }
    const result = writeCellEdits(services, plan, {}, gestureLabel(services, label, plan.typed.length + plan.computed.length));
    if (result.refused) return all(result.refused);
    if (result.written > 1) notifier.note(t('budget.pivot.written', { count: result.written }), { action: undo });
    return told(result.written, result.skipped);
  };

  /** F-BUD-16: Delete Line: every entry of the line, in one gesture, asked first. */
  const removeLine = async (row: PivotRow): Promise<void> => {
    if (!row.dims || !row.scenario) return;
    const probe = { scenario: row.scenario, dims: row.dims };
    const title = t('budget.pivot.deleteLine.title');
    const count = lineEntries(ctx, projectId, probe).length;
    if (!(await notifier.confirm(t('budget.pivot.deleteLine.question', { line: cellName(model, row, null), count }), { title, destructive: true, yes: t('budget.entry.deleteLine'), no: t('kit.cancel') }))) return;
    const answers: EntryAnswers = {};
    for (;;) {
      const outcome = deleteLine(services, projectId, probe, { label: title, command: 'budget.deleteLine' }, answers);
      if (outcome.kind === 'written') return notifier.note(t('budget.pivot.deleteLine.done', { count: outcome.deleted }), { action: undo });
      if (outcome.kind === 'refused') return void notifier.inform(outcome.refusal.message, { title, level: 'warning' });
      if (outcome.question === 'reason') {
        const reason = await askReason(reasonPrompt(services, outcome.months, outcome.changes));
        if (reason === null) return;
        answers.reason = reason;
      } else if (await notifier.confirm(t('budget.order.under', { count: outcome.coverage.count, amounts: outcome.coverage.amounts, line: outcome.coverage.label }), { title: t('budget.order.under.title') })) answers.underOrder = true;
      else return;
    }
  };

  /** A double click on a cell another feature owns goes to that feature first (its window); when it does not answer, the grid edits in place or opens the cell. */
  const ownedDoubleClick = (event: MouseEvent): void => {
    const cell = event.target instanceof Element ? event.target.closest('td[data-column]') : null;
    const row = rowOf(cell?.closest('tr')?.getAttribute('data-row-id') ?? undefined);
    const index = cell ? built.indexOf(cell.getAttribute('data-column') ?? '') : -1;
    if (row && index >= 0 && cellExtension(services, model, row, index) && openedInExtension(services, model, row, index)) event.stopPropagation();
  };

  /** R-BUD-78: what a double click on a cell opens: the entry form, the work item, what the cell adds up — or the reason it opens nothing. */
  const openCell = (row: PivotRow, columnId: string | null): void => {
    const index = columnId ? built.indexOf(columnId) : -1;
    if (index < 0) {
      if (columnId === TOTAL_ID && row.role !== 'structure') return showList(row, null);
      if (row.node) return fold(row.node);
      return openRecord(rowRecord(model, row, 'item') ?? rowRecord(model, row, 'line'));
    }
    if (openedInExtension(services, model, row, index)) return;
    const action = cellOpening(services, model, row, index);
    if (action.kind === 'message') return void notifier.inform(lockText(services, model, action.code, row), { title: label });
    if (action.kind === 'entry') return void openEntry(row, index);
    const item = action.kind === 'item' ? rowRecord(model, row, 'item') : null;
    return item ? openRecord(item) : showList(row, index);
  };

  const runAction = (action: PivotAction, row: PivotRow | undefined, columnId: string | null): void => {
    const index = columnId ? built.indexOf(columnId) : -1;
    const month = index >= 0 ? model.columns[index]?.start : undefined;
    switch (action) {
      case 'editEntry': return void openEntry(row, index);
      // F-BUD-13 (Bud_EntryForm.AddEntry): always a NEW entry; the month that already holds one asks at Save (R-BUD-16).
      case 'addEntry': return void openEntry(row, index, true);
      case 'deleteLine': return row ? void removeLine(row) : undefined;
      case 'openItem': return row ? (row.items.length === 1 ? openRecord(rowRecord(model, row, 'item')) : showList(row, index >= 0 ? index : null)) : undefined;
      case 'listCell': return row ? showList(row, index >= 0 ? index : null) : undefined;
      case 'corrections': {
        if (!row?.dims || !row.scenario || !month) return;
        const lines = corrections(ctx, projectId, { entry: { scenario: row.scenario, dims: row.dims }, month }).map(correctionText);
        // C-BUD-58 (Bud_Corrections.ShowList): the note, then the list under its caption.
        return void notifier.report(t('budget.corrections.cell'), lines.length > 0 ? `${t('budget.corrections.cellNote')}\n\n${t('budget.corrections.list')}\n${lines.join('\n')}` : t('budget.corrections.none'));
      }
      case 'openLine': return row ? openRecord(rowRecord(model, row, 'line')) : undefined;
      case 'openProject': return ctx.work?.levels[0] ? app.openRecord(ctx.work.levels[0].entity, projectId) : undefined;
      case 'entries': return setOpen({ kind: 'list', list: entryList(services, model), entries: true });
      case 'filters': return setOpen({ kind: 'filters' });
      case 'expandAll': return setState({ ...state, collapsed: [] });
      case 'collapseAll': return setState({ ...state, collapsed: [...model.foldable] });
    }
  };

  const factsOf = (cell: { rowId: string; columnId: string } | null) => menuFacts(model, rowOf(cell?.rowId), cell ? built.indexOf(cell.columnId) : -1, cell?.columnId === LABEL_ID);
  // R-BUD-95: the bar follows the cell under the cursor; it is drawn again only when what it offers changes.
  const bar = barRows(factsOf(active.current));
  const barSignature = (rows: typeof bar): string => rows.map((row) => `${row.action}:${row.reason ?? ''}`).join('|');
  void barKey;
  const notice = useMemo(() => pivotNotice(services, model), [model]);
  const summary = useMemo(() => filterLines(services, model), [model]);
  const period = model.period;
  const slide = (months: number): void => { const next = shiftPeriod(period, months); setState({ ...state, from: next.from, to: next.to }); };

  return (
    <section class="pivot" data-testid="pivot" aria-label={label}>
      <div class="pivot__bar" role="toolbar" aria-label={label}>
        {model.layouts.length > 1 ? (
          <Segmented label={t('budget.pivot.layout')} value={model.layout.key} options={model.layouts.map((layout) => ({ value: layout.key, label: layout.label ?? layout.key }))} onChange={(key) => setState({ ...state, layout: key })} />
        ) : null}
        <span class="pivot__period">
          <Button size="sm" onClick={() => slide(-12)} aria-label={t('budget.pivot.period.back')} title={t('budget.pivot.period.back')} data-testid="pivot-period-back">‹</Button>
          <Button size="sm" onClick={() => setState({ ...state, from: null, to: null })} title={t('budget.pivot.period.reset')} data-testid="pivot-period">{t('budget.pivot.summary.periodValue', { from: monthText(app.ws, period.from), to: monthText(app.ws, period.to) })}</Button>
          <Button size="sm" onClick={() => slide(12)} aria-label={t('budget.pivot.period.forward')} title={t('budget.pivot.period.forward')} data-testid="pivot-period-forward">›</Button>
        </span>
        <Button size="sm" onClick={() => setOpen({ kind: 'filters' })} data-testid="pivot-filters-open">{t('budget.pivot.menu.filters')}</Button>
        <div class="pivot__end">
          {bar.map((row) => (
            <Button
              key={row.action} size="sm" data-testid={`pivot-${row.action}`} disabled={row.enabled ? false : reasonText(app, services, model, row.reason, rowOf(active.current?.rowId)) ?? true}
              onClick={() => runAction(row.action, rowOf(active.current?.rowId), active.current?.columnId ?? null)}
            >{actionLabel(app, model, row.action)}</Button>
          ))}
          <Button size="sm" onClick={() => api.current?.run('exportXlsx')} data-testid="pivot-export">{t('budget.pivot.export')}</Button>
          {gridViews.switcher}
        </div>
      </div>
      {locked !== '' ? <div class="pivot__banner" role="status" data-testid="pivot-banner">{locked}</div> : null}
      {model.tooMany ? <div class="pivot__banner" role="status">{model.tooMany}</div> : null}
      <div class="pivot__notice" data-testid="pivot-notice" aria-live="polite">{notice}</div>
      <div class="pivot__summary" data-testid="pivot-summary">
        {summary.map((line, index) => { const shown = cutSummary(line, SUMMARY_MAX); return <div key={index} title={shown.cut ? line : undefined} data-cut={shown.cut ? 'true' : undefined}>{shown.text}</div>; })}
      </div>
      <div class="pivot__grid" onDblClickCapture={ownedDoubleClick}>
        <DataGrid<PivotRow>
          columns={built.columns} rows={model.rows} rowId={(row) => row.id} label={label} frozenCount={1} testId="grid-pivot"
          // The tree keeps its shape under a sort or a filter of a column: siblings are ordered under their row, a match is shown with the rows it sits under.
          rowHeight={ROW_HEIGHTS[app.personal.prefs.density()]} outline={PIVOT_OUTLINE} features={{ group: false }}
          viewState={gridViews.state} onViewStateChange={gridViews.onChange}
          onEdit={model.readOnly ? undefined : edit}
          cellClass={(row, column) => cellClassOf(services, model, built, row, column.id)} rowClass={rowClassOf}
          onApi={(next) => { if (next) api.current = next; }}
          onActiveCellChange={(rowId, columnId) => {
            active.current = rowId && columnId ? { rowId, columnId } : null;
            const next = barSignature(barRows(factsOf(active.current)));
            setBarKey((held) => (held === next ? held : next));
          }}
          onOpenRow={(row) => { const cell = api.current?.selectedCells?.()[0]; openCell(row, cell && cell.rowId === row.id ? cell.columnId : null); }}
          menuItems={(target) => {
            const row = rowOf(target.rowIds[0]);
            const facts = menuFacts(model, row, target.columnId ? built.indexOf(target.columnId) : -1, target.columnId === LABEL_ID);
            const added = model.options.menu && model.options.menu.length > 0 ? [{ kind: 'separator' as const }, ...app.menu(model.options.menu)] : [];
            return [...cellMenu(app, services, model, facts, row), ...added, { kind: 'separator' }, ...app.menu([...GRID_MENU_IDS])];
          }}
          onMenuRun={(id, target) => {
            const asked = readMenuId(id);
            if (asked.kind === 'command') return void app.run(id);
            if (asked.kind === 'layout') return setState({ ...state, layout: asked.key });
            runAction(asked.action, rowOf(target.rowIds[0]), target.columnId);
          }}
          menuHeader={locked !== '' ? locked : undefined}
          onExport={(table, format) => notifier.note(t('records.exported', { file: exportTable(app.env, table, format, { csv: csvOptionsFor(app.ws.config.pack().locale) }) }))}
          emptyText={t('budget.pivot.empty')}
        />
      </div>
      {open?.kind === 'filters' ? <PivotFilters model={model} onClose={() => setOpen(null)} onApply={(next) => { setState(next); setOpen(null); }} /> : null}
      {open?.kind === 'reason' ? <ReasonDialog prompt={open.prompt} onAnswer={open.answer} /> : null}
      {open?.kind === 'list' ? (
        <CellListDialog
          list={open.list} title={t(open.entries ? 'budget.pivot.entries.title' : open.list.computed ? 'budget.pivot.list.title' : 'budget.pivot.list.title.entered')} onClose={() => setOpen(null)} onOpen={(target) => { setOpen(null); openRecord(target); }}
          onOwned={(line) => { const opened = !!line.owned && entryOpenedInExtension(services, model, line.owned); if (opened) setOpen(null); return opened; }}
          onDetails={open.entries ? (entry) => void notifier.report(t('budget.pivot.entries.detailsTitle'), entryDetails(services, model, entry)) : undefined}
        />
      ) : null}
    </section>
  );
}
