// The commands of the budget: the spread tool of a work item, the entry form,
// the periods of the actuals, the currencies, the check of the purchase
// orders and the materialised copy of the computed scenario. Any screen
// offers them by their id (a menu of the pack, the palette, a toolbar).
import { budgetContext } from '../../../application/budget/context';
import { budgetProjectOf } from '../../../application/budget/item-summary';
import { projectJournal } from '../../../application/budget/corrections';
import { materializeForecast } from '../../../application/budget/export';
import { checkOrders, fixOrderAmounts } from '../../../application/budget/orders';
import { closeMonth, monthOffered, periodQuestion } from '../../../application/budget/periods';
import { raisedTotal } from '../../../application/budget/spread-tool';
import type { Command } from '../../../application/commands';
import { amountWithCode } from '../../../domain/budget/manual';
import { formatCents } from '../../../domain/util/money';
import type { App } from '../../shell/app-model';
import { budgetDialogs, PIVOT_VIEW, servicesOf } from './state';

export function budgetCommands(app: App): Command[] {
  const ctx = () => budgetContext(app.ws);
  const itemOf = (selection?: { entity: string; ids: string[] }): string | undefined => {
    const work = ctx()?.work;
    return work && selection?.entity === work.options.item.entity && selection.ids.length === 1 ? selection.ids[0] : undefined;
  };
  // TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK: a command of a part of the budget the pack
  // does not declare is not offered (`available`); one that is greyed says what to do first, never its own name.
  const off = (key: string): string => app.t(key);
  /** The budget screen of the pack: its first project view drawn as the pivot of the ledger. */
  const budgetView = () => (ctx() ? app.projectViews().find((view) => view.kind === PIVOT_VIEW) : undefined);
  return [
    {
      // R-SCH-100: not a writing command: on a read-only workspace the window opens locked.
      id: 'budget.spread', label: () => app.t('budget.spread.open'), writes: false, group: 'budget',
      available: () => ctx()?.options.forecast?.spread !== undefined,
      enabled: (c) => (itemOf(c.selection) ? true : off('budget.spread.select')),
      async run(c) {
        const itemId = itemOf(c.selection);
        const budget = ctx();
        if (!itemId || !budget) return;
        // R-SMX-49 (V-285): months already above the amount typed raise the Total of the window: said and asked before it opens.
        const raised = raisedTotal(budget, itemId, c.args?.total);
        if (raised) {
          const said = { months: amountWithCode(raised.months, raised.currency), typed: amountWithCode(raised.typed, raised.currency) };
          if (!await app.notifier.confirm(app.t('budget.spread.raisedQuestion', said), { title: app.t('budget.spread.open') })) return;
        }
        budgetDialogs.set({ spread: { itemId, total: raised ? formatCents(raised.months) : c.args?.total } });
      },
    },
    {
      // F-SCH-05, C-SCH-49: Open Budget: the budget screen of the pack, on the project of what is selected (a line, a work item, a project).
      id: 'budget.open', label: () => app.t('budget.open'), writes: false, group: 'budget',
      enabled: (c) => (budgetView() && (budgetProjectOf(servicesOf(app), c.selection) ?? c.project ?? app.currentProject()) ? true : app.t('budget.open.select')),
      run: (c) => {
        const view = budgetView();
        const projectId = budgetProjectOf(servicesOf(app), c.selection) ?? c.project ?? app.currentProject();
        if (view && projectId) app.navigate({ page: 'project', projectId, viewId: view.id });
      },
    },
    {
      id: 'budget.entry', label: () => app.t('budget.entry.new'), writes: true, group: 'budget',
      available: () => ctx() !== undefined,
      enabled: (c) => ((c.project ?? app.currentProject()) ? true : off('budget.needsProject')),
      // R-BUD-24: the closing of the previous month is offered before an amount is typed, never at the opening of the workspace.
      run: async (c) => { const projectId = c.project ?? app.currentProject(); if (!projectId) return; await offerClosing(app); budgetDialogs.set({ entry: { projectId } }); },
    },
    {
      id: 'budget.periods', label: () => app.t('budget.period.title'), writes: true, group: 'budget',
      available: () => ctx()?.options.periods !== undefined,
      run: async () => { await offerClosing(app); budgetDialogs.set({ periods: true }); },
    },
    {
      id: 'budget.currencies', label: () => app.t('budget.currency.title'), writes: false, group: 'budget',
      available: () => ctx()?.options.currencies !== undefined,
      run: () => budgetDialogs.set({ currencies: true }),
    },
    {
      // F-BUD-21: the journal of the corrections of the project, read-only: every line, the deleted ones too, the most recent first.
      id: 'budget.corrections', label: () => app.t('budget.corrections.project'), writes: false, group: 'budget',
      available: () => ctx()?.options.corrections !== undefined,
      enabled: (c) => ((c.project ?? app.currentProject()) ? true : off('budget.needsProject')),
      run: (c) => {
        const live = ctx();
        const projectId = c.project ?? app.currentProject();
        if (!live || !projectId) return;
        const journal = projectJournal(servicesOf(app), live, projectId);
        app.notifier.report(journal.title, journal.text);
      },
    },
    {
      // R-BUD-89: Check Orders: every order whose amount differs from its lines, and the fix proposed.
      id: 'budget.orders.check', label: () => app.t('budget.order.check'), writes: true, group: 'budget',
      available: () => ctx()?.options.orders !== undefined,
      run: async () => {
        const live = ctx();
        if (!live) return;
        const gaps = checkOrders(live).gaps;
        if (gaps.length === 0) return void app.notifier.inform(app.t('budget.order.check.ok'), { title: app.t('budget.order.check.title') });
        const text = [...gaps.map((gap) => app.t('budget.order.gap', { number: gap.number, amount: formatCents(gap.amount, { group: ',' }), lines: gap.lines, total: formatCents(gap.total, { group: ',' }) })), '', app.t('budget.order.check.fix', { count: gaps.length })].join('\n');
        if (!(await app.notifier.confirm(text, { title: app.t('budget.order.check.title') }))) return;
        const fixed = fixOrderAmounts(servicesOf(app), app.t('budget.order.check'));
        app.notifier.note(fixed.ok ? app.t('budget.order.check.fixed', { count: fixed.value }) : fixed.refusal.message, fixed.ok ? {} : { level: 'warning' });
      },
    },
    {
      // R-BUD-39: the stored copy of the computed scenario, for an export or another tool.
      id: 'budget.materialize', label: () => app.t('budget.materialize.gesture'), writes: true, group: 'budget',
      available: () => ctx()?.options.forecast !== undefined,
      run: () => { app.notifier.note(app.t('budget.materialize.done', { ...materializeForecast(servicesOf(app), app.t('budget.materialize.gesture')) })); },
    },
  ];
}

/** R-BUD-24: from a day of the month on, the previous month still open is offered for closing, once per month and session. */
export async function offerClosing(app: App): Promise<void> {
  const services = servicesOf(app);
  const month = monthOffered(services);
  if (!month) return;
  if (!(await app.notifier.confirm(periodQuestion(services, 'offer', month), { title: app.t('budget.period.title') }))) return;
  const done = closeMonth(services, app.t('budget.period.how.offer', { day: budgetContext(app.ws)?.options.periods?.offerFromDay ?? 20 }));
  app.notifier.note(done.ok ? done.text : done.refusal.message, done.ok ? {} : { level: 'warning' });
}
