// The context menu a grid shows when its screen brings none (architecture
// § 8 bis B, "context menu"): the gestures of the grid itself - clipboard,
// fill, select, find, filters, columns, export. A screen that has commands
// of its own gives its menu instead (and usually ends it with these).
import type { MenuItem } from '../../../application/commands';
import type { Translate } from '../context';
import type { GridActionId, GridApi } from './types';

const SEPARATOR: MenuItem = { kind: 'separator' };
const WRITES: readonly GridActionId[] = ['cut', 'paste', 'clear', 'fillDown', 'fillRight'];
/** The lines of the menu, in groups; an empty group leaves no separator. */
const GROUPS: readonly (readonly GridActionId[])[] = [
  ['cut', 'copy', 'paste', 'clear'], ['fillDown', 'fillRight'], ['selectAll', 'find', 'clearFilters', 'columns', 'autoFit'], ['exportXlsx', 'exportCsv'],
];
const HIDDEN_WHEN_OFF: readonly GridActionId[] = ['find', 'columns', 'exportXlsx', 'exportCsv', 'fillDown', 'fillRight'];

export interface DefaultMenuOptions {
  /** False: the lines that write are left out rather than greyed (a read-only table has nothing to cut). */
  writable: boolean;
  /** What the grid offers at all: an action it does not have is not listed. */
  offered(action: GridActionId): boolean;
}

/** The lines of the default menu, each greyed with its reason when it cannot run now. */
export function defaultMenuItems(api: GridApi, t: Translate, options: DefaultMenuOptions): MenuItem[] {
  const items: MenuItem[] = [];
  for (const group of GROUPS) {
    const lines: MenuItem[] = [];
    for (const action of group) {
      if (!options.writable && WRITES.includes(action)) continue;
      if (HIDDEN_WHEN_OFF.includes(action) && !options.offered(action)) continue;
      const state = api.can(action);
      lines.push({ kind: 'command', id: action, label: t(`grid.menu.${action}`), enabled: state === true, reason: state === true ? undefined : state });
    }
    if (lines.length === 0) continue;
    if (items.length > 0) items.push(SEPARATOR);
    items.push(...lines);
  }
  return items;
}
