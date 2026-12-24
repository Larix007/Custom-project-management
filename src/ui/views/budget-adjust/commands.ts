// The adjustments in the interface: the command that lists the totals typed
// of the project shown, and the extension the Budget grid asks for the cells
// of the adjustments (a total, a subtotal, an Adjustment line) — registered
// for the workspace, so that the grid names no feature.
import { adjustContext } from '../../../application/budget-adjust/context';
import { adjustExtension } from '../../../application/budget-adjust/cells';
import { registerCellExtension } from '../../../application/budget/extensions';
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { adjustDialogs, servicesOf } from './state';

const extended = new WeakSet<object>();

export function adjustCommands(app: App): Command[] {
  const services = servicesOf(app);
  if (!extended.has(app.ws.store)) {
    extended.add(app.ws.store);
    registerCellExtension(app.ws.store, adjustExtension({
      ask: (cell, window) => adjustDialogs.set({ ask: { cell, window } }),
      edit: (projectId, id) => adjustDialogs.set({ edit: { projectId, id } }),
      inform: (title, text) => void app.notifier.inform(text, { title }),
      note: (text) => app.notifier.note(text),
    }));
  }
  const label = (): string => services.i18n.t('adjust.command.list');
  return [
    {
      // F-BUD-30, F-BUD-31: every total typed of the project, its drift, and "recalculate".
      id: 'budget.adjustments', label, writes: false, group: 'budget',
      enabled: (c) => (adjustContext(services) && (c.project ?? app.currentProject()) ? true : label()),
      run: (c) => { const projectId = c.project ?? app.currentProject(); if (projectId) adjustDialogs.set({ list: { projectId } }); },
    },
  ];
}
