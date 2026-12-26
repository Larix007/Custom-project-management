// The gesture over the cells of a mode of amounts, as the Tracker answers it
// (R-SMX-48, R-SMX-49; Smx_CostView.HandleCells): nothing is written unless
// every cell is accepted. The refusals are told all together, each once with
// its number of cells (R-SMX-60), and when one of them is a locked cost the
// tool of the FIRST locked cell is offered; several amounts are asked once.
import type { Ctx } from '../../../application/commands';
import { applyEntries, type EntryOptions, type EntryRefused, type MatrixEntry, type MatrixTarget } from '../../../application/matrix/edits';
import type { MatrixModel } from '../../../application/matrix/model';
import type { Refusal } from '../../../domain/model/records';
import { groupRefusals, type EditAnswer } from '../../kit/grid';
import type { App } from '../../shell/app-model';
import { nounsOf } from './menus';

type Say = (key: string, params?: Record<string, unknown>) => string;

export interface LockedCell { tool: 'spread' | 'form'; item: string; label: string; total?: string }

/** The first locked cell of a gesture, with the tool that changes it. */
export function firstLocked(refusals: readonly EntryRefused[]): LockedCell | undefined {
  for (const { refusal: { params } } of refusals) {
    if ((params?.tool === 'spread' || params?.tool === 'form') && typeof params.item === 'string') {
      return { tool: params.tool, item: params.item, label: String(params.label ?? params.item), ...(typeof params.total === 'string' ? { total: params.total } : {}) };
    }
  }
  return undefined;
}

/**
 * What is asked (Dom_CostView.SingleQuestion, ToolQuestion): one locked cell alone turns "Nothing was changed." into the
 * offer of its tool; else every distinct refusal, then the offer for the first locked cell, by its label.
 */
export function lockedQuestion(refusals: readonly EntryRefused[], cells: number, t: Say, say: (refusal: Refusal) => string, item: string): string {
  const locked = firstLocked(refusals);
  if (!locked) return '';
  if (cells === 1) return `${say(refusals[0]!.refusal).replace(t('matrix.nothingChanged'), '').trim()} ${t(locked.tool === 'spread' ? 'matrix.cost.adjustSpread' : 'matrix.cost.openItem', { item })}`;
  const told = groupRefusals(refusals.map(({ refusal }) => ({ reason: say(refusal) })))
    .map((group) => (group.count > 1 ? t('grid.report.cells', { count: group.count, reason: group.reason }) : group.reason));
  return [...told, t(locked.tool === 'spread' ? 'matrix.cost.adjustSpreadOf' : 'matrix.cost.openItemOf', { item, label: locked.label })].join('\n\n');
}

export interface CostGesture {
  app: App;
  model: MatrixModel;
  /** The title of the questions: the name of the view. */
  title: string;
  entries: readonly MatrixEntry[];
  options: EntryOptions;
  columnOf(target: MatrixTarget): string;
}

export function runCostGesture({ app, model, title, entries, options, columnOf }: CostGesture): EditAnswer {
  const { t, notifier } = app;
  const { item } = nounsOf(model);
  const refused = (refusals: readonly EntryRefused[]): EditAnswer => {
    const locked = firstLocked(refusals);
    if (!locked) return { written: 0, refusals: refusals.map(({ target, refusal }) => ({ rowId: target.rowId, columnId: columnOf(target), reason: app.say(refusal) })) };
    const entity = model.ctx.work.options.item.entity;
    void notifier.confirm(lockedQuestion(refusals, entries.length, t, app.say, item), { title }).then((yes) => {
      if (!yes) return;
      const on: Partial<Ctx> = { selection: { entity, ids: [locked.item] } };
      // V-285: the amount typed goes to the spread window only from that cell alone.
      if (locked.tool === 'spread' && app.state('budget.spread', on).enabled) void app.run('budget.spread', { ...on, args: { total: entries.length === 1 ? locked.total : undefined } });
      else app.openRecord(entity, locked.item);
    });
    return { refusals: [], asked: true };
  };
  const write = (): EditAnswer => {
    const report = applyEntries(model.ctx, entries, options);
    if (report.refusals.length > 0) return refused(report.refusals);
    if (report.written > 0) notifier.note(t('matrix.cost.written', { count: report.written, mode: model.mode.label }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    return { refusals: [], written: report.written };
  };
  const checked = applyEntries(model.ctx, entries, { ...options, dryRun: true });
  if (checked.refusals.length > 0) return refused(checked.refusals);
  if (checked.written <= 1) return write();
  void notifier.confirm(t('matrix.cost.confirm', { count: checked.written, mode: model.mode.label, item }), { title }).then((yes) => {
    const answer = yes ? write() : undefined;
    // A rule of the store refused what the check accepted: the grid has closed the gesture, it is said here.
    if (answer && !answer.asked && answer.refusals.length > 0) void notifier.inform(answer.refusals.map((refusal) => refusal.reason).join('\n\n'), { title, level: 'warning' });
  });
  return { refusals: [], asked: true };
}
