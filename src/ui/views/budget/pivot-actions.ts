// The context menu and the action bar of a pivot view (F-BUD-46, R-BUD-94,
// R-BUD-95): the rows the domain declares, worded. An action that cannot run
// stays in the menu, greyed, with its reason; the writing actions are greyed
// in read-only mode and when the amounts are shown converted (R-BUD-74).
import type { BudgetServices } from '../../../application/budget/context';
import { lockText, type PivotModel, type PivotRow } from '../../../application/budget/pivot-model';
import type { MenuItem } from '../../../application/commands';
import { menuRows, type MenuFacts, type MenuReason, type MenuRow, type PivotAction } from '../../../domain/budget/pivot-menu';
import type { LockCode } from '../../../domain/budget/pivot-cells';
import type { App } from '../../shell/app-model';

export const PV = 'pivot:';
const LAYOUT = 'layout:';

const OWN_REASONS: readonly MenuReason[] = ['noCell', 'noItem', 'noLine', 'noEntryLine', 'notTyped', 'noMonth', 'nothingFolded', 'allFolded'];

/** The facts the menu and the bar are judged on: the row and the column of the cell (none: nothing selected). */
export function menuFacts(model: PivotModel, row: PivotRow | undefined, index: number, onLabel: boolean): MenuFacts {
  const column = index >= 0 ? model.columns[index] : undefined;
  const typed = row?.nature === 'actual' || row?.nature === 'plain';
  return {
    cell: row !== undefined, role: row?.role ?? null, nature: row?.nature ?? null, column: column ? column.kind : onLabel ? 'label' : null,
    readOnly: model.readOnly, converted: model.display?.converted === true, filtered: model.kept !== null, items: row?.items.length ?? 0,
    hasLine: (row?.line ?? '') !== '', directEntries: row && row.role === 'direct' && typed ? row.entries.length : 0,
    journal: model.ctx.options.corrections !== undefined, folded: model.state.collapsed.filter((key) => model.foldable.includes(key)).length, foldable: model.foldable.length,
  };
}

export function reasonText(app: App, services: BudgetServices, model: PivotModel, reason: MenuReason | undefined, row?: PivotRow): string | undefined {
  if (!reason) return undefined;
  if (reason === 'readOnly') return app.t('readOnly.banner', { reason: app.ws.store.readOnly().reason ?? '' });
  return OWN_REASONS.includes(reason) ? app.t(`budget.pivot.menu.reason.${reason}`) : lockText(services, model, reason as LockCode, row);
}

export const actionLabel = (app: App, model: PivotModel, action: PivotAction): string => {
  const dimension = (kind: 'line' | 'item'): string => model.ctx.options.ledger.dimensions.find((candidate) => candidate.kind === kind)?.label ?? '';
  const root = model.ctx.work?.levels[0];
  const project = root ? model.ctx.reader.entityDef(root.entity)?.label ?? '' : '';
  return app.t(`budget.pivot.menu.${action}`, { item: dimension('item'), line: dimension('line'), project });
};

/** F-BUD-46: the menu of a cell: its gestures, what opens from it, the layouts (the one shown is marked), the view. */
export function cellMenu(app: App, services: BudgetServices, model: PivotModel, facts: MenuFacts, row?: PivotRow): MenuItem[] {
  const items: MenuItem[] = [];
  const add = (held: MenuRow): void => {
    if (held.group && items.length > 0) items.push({ kind: 'separator' });
    items.push({ kind: 'command', id: `${PV}${held.action}`, label: actionLabel(app, model, held.action), enabled: held.enabled, reason: reasonText(app, services, model, held.reason, row) });
  };
  const has = (kind: 'line' | 'item'): boolean => model.ctx.options.ledger.dimensions.some((dimension) => dimension.kind === kind);
  // What the ledger does not have is not offered: a work item, a line of the hierarchy, a project record.
  const rows = menuRows(facts).filter((held) => (held.action === 'openItem' ? has('item') : held.action === 'openLine' ? has('line') : held.action === 'openProject' ? model.ctx.work !== undefined : true));
  const view = rows.findIndex((held) => held.action === 'filters');
  rows.slice(0, view).forEach(add);
  if (model.layouts.length > 1) {
    items.push({ kind: 'separator' });
    for (const layout of model.layouts) {
      const shown = layout.key === model.layout.key;
      items.push({ kind: 'command', id: `${PV}${LAYOUT}${layout.key}`, label: `${shown ? '✓ ' : ''}${layout.label ?? layout.key}`, enabled: true });
    }
  }
  rows.slice(view).forEach(add);
  return items;
}

/** What a menu id asks for: an action of the view, a layout, or a command of the application. */
export function readMenuId(id: string): { kind: 'action'; action: PivotAction } | { kind: 'layout'; key: string } | { kind: 'command' } {
  if (!id.startsWith(PV)) return { kind: 'command' };
  const rest = id.slice(PV.length);
  return rest.startsWith(LAYOUT) ? { kind: 'layout', key: rest.slice(LAYOUT.length) } : { kind: 'action', action: rest as PivotAction };
}
