// The gestures of the grid as commands of the registry (architecture § 5.3
// and § 8 bis B): the context menu of every table and the palette read them
// here. They act on the grid the user works in. Copy, cut and paste carry no
// shortcut of their own: the keys of the browser already do them, in a grid
// as in a text box.
import type { Command } from '../../application/commands';
import type { GridActionId } from '../kit/grid';
import type { App } from './app-model';

/** The lines the context menu of a table starts with ('-' is a separator). */
export const GRID_MENU_IDS: readonly string[] = [
  'grid.cut', 'grid.copy', 'grid.paste', 'grid.clear', '-', 'grid.fillDown', 'grid.fillRight', '-',
  'grid.selectAll', 'grid.find', 'grid.clearFilters', 'grid.columns', 'grid.autoFit', '-', 'grid.exportXlsx', 'grid.exportCsv',
];

const WRITES: readonly GridActionId[] = ['cut', 'paste', 'clear', 'fillDown', 'fillRight'];
const ACTIONS: readonly GridActionId[] = [
  'cut', 'copy', 'paste', 'clear', 'fillDown', 'fillRight', 'selectAll', 'find', 'clearFilters', 'columns', 'autoFit', 'exportXlsx', 'exportCsv',
];

export function gridCommands(app: App): Command[] {
  const { t } = app;
  return ACTIONS.map((action): Command => ({
    id: `grid.${action}`,
    label: () => t(`gridCommand.${action}`),
    writes: WRITES.includes(action),
    group: 'grid',
    enabled: () => app.grids.active()?.can(action) ?? t('gridCommand.noGrid'),
    run: () => app.grids.active()?.run(action),
  }));
}
