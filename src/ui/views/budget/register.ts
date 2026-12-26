// The budget feature of the interface: its commands (the spread of a work
// item, the entry form, the periods, the currencies, Check Orders, the copy of
// the computed scenario) and the dialogs they open. Purchase orders and
// project events are records of the pack: the generic record screens show
// them, with the rules application/budget installs on the store.
import { budgetContext } from '../../../application/budget/context';
import { itemDeletionWarning, orderImpacts } from '../../../application/budget/order-report';
import { derivedOrderFields, reopenQuestion } from '../../../application/budget/orders';
import type { Register } from '../../shell/plugins';
import { BudgetDialogs } from './BudgetDialogs';
import { budgetCommands } from './commands';
import { PivotView } from './PivotView';
import { ItemBudgetPanel, hasItemBudget } from './ItemBudgetPanel';
import { itemBudgetPart, orderPart, rootCurrencyPart } from './form-part';
import { PIVOT_VIEW, servicesOf } from './state';
import './pivot.css';
import { BUDGET_OPTION_SCHEMA } from '../../../domain/budget/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('budget', BUDGET_OPTION_SCHEMA);
  plugins.overlays.register('budget.dialogs', BudgetDialogs);
  plugins.commands.register('budget', budgetCommands);
  // The pivot tree with a time axis: any pack shows a ledger with it (the Tracker calls it "Budget").
  plugins.views.register(PIVOT_VIEW, PivotView);
  // F-SCH-15: the Budget section of the form of a work item: gap to the estimate, what the budget counts, Spread..., Open Budget.
  plugins.recordPanels.register('budget', { title: 'budget.item.tab', component: ItemBudgetPanel, applies: hasItemBudget });
  // F-SCH-15: the Budget lines of the window of a work item, when the pack names them (`features.forms`).
  plugins.formParts.register('budget.item', itemBudgetPart);
  // R-DAT-56: the form of a new root record (a project) opens on the default currency.
  plugins.formParts.register('budget.currency', rootCurrencyPart);
  // R-BUD-87: the form of an order asks before a closed order counts again in the committed amount.
  plugins.formParts.register('budget.order', orderPart);
  // R-SCH-62: deleting a work item that carries typed entries or a counted forecast says what leaves the budget, whatever the screen.
  plugins.deletionWarnings.register('budget', (app, entity, ids) => {
    const services = servicesOf(app);
    if (budgetContext(services)?.work?.options.item.entity !== entity) return [];
    const warning = itemDeletionWarning(services, ids);
    return warning === '' ? [] : [warning];
  });
  // R-BUD-87: the amount of an order that has lines is their sum: locked, with the reason, wherever the order is edited.
  plugins.fieldLocks.register('budget.orders', (app, entity, record) => derivedOrderFields(servicesOf(app), entity, record));
  // R-BUD-87: the same question wherever the status of a closed order is written: its form, a cell typed in the list, a block pasted.
  plugins.writeQuestions.register('budget.orders', (app, entity, write) => reopenQuestion(servicesOf(app), entity, write.before, write.values));
  // R-BUD-88: after an order changed its amount, its status or its project, the entries that cite its number are counted; none is changed.
  plugins.saveReports.register('budget.orders', (app, change) =>
    orderImpacts(servicesOf(app), change).map((text) => ({ text, title: app.t('budget.order.impact.title') })));
};
