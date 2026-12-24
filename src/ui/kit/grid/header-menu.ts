// The menu of a column header (right click): sort, filter, freeze, hide,
// group, fit, select. Lines in the shape the Menu of the kit draws.
import type { MenuItem } from '../../../application/commands';
import { isFilterActive, withFilter } from './filter';
import type { GridRuntime } from './runtime';
import { selectColumns } from './selection';
import { withSort } from './sort';
import { freezeUpTo, setColumnHidden, setColumnPin, toggleGroupBy } from './view-state';

export interface HeaderMenuHelpers {
  autoFit(columnId: string): void;
}

const line = (id: string, label: string, enabled = true, reason?: string): MenuItem => ({ kind: 'command', id, label, enabled, reason });
const SEPARATOR: MenuItem = { kind: 'separator' };
const HOST_PREFIX = 'host:';

export function headerMenuItems<R>(rt: GridRuntime<R>, columnId: string): MenuItem[] {
  const { t, model, props } = rt;
  const column = model.columnById.get(columnId);
  if (!column) return [];
  const { view, features } = model;
  const index = model.columns.findIndex((other) => other.id === columnId);
  const pin = index < model.leftCount ? 'left' : index >= model.leftCount + model.centerCount ? 'right' : null;
  const sorted = view.sort.find((spec) => spec.columnId === columnId);
  const items: MenuItem[] = [];
  // What the hosting view offers on this header comes first, under ids of its own ("host:…").
  const hosted = props.headerMenuItems?.(columnId) ?? [];
  if (hosted.length > 0) items.push(...hosted.map((item) => (item.kind === 'command' ? { ...item, id: `${HOST_PREFIX}${item.id}` } : item)), SEPARATOR);
  if (props.sortable !== false && column.sortable !== false) {
    items.push(line('sortAsc', t('grid.sortAsc'), sorted?.dir !== 'asc'), line('sortDesc', t('grid.sortDesc'), sorted?.dir !== 'desc'));
    if (sorted) items.push(line('sortNone', t('grid.header.sortNone')));
    items.push(SEPARATOR);
  }
  if (props.filterable !== false && column.filterable !== false) {
    items.push(line('filter', t('grid.header.filter')));
    if (isFilterActive(view.filters[columnId])) items.push(line('filterNone', t('grid.clearFilter')));
    items.push(SEPARATOR);
  }
  if (features.columns) {
    items.push(line('freeze', t('grid.header.freeze'), pin !== 'right'));
    if (model.leftCount > 0) items.push(line('unfreeze', t('grid.header.unfreeze')));
    items.push(pin === 'right' ? line('unpin', t('grid.header.unpin')) : line('pinRight', t('grid.header.pinRight')));
    items.push(line('hide', t('grid.header.hide'), model.columns.length > 1, t('grid.header.lastColumn')), SEPARATOR);
  }
  if (features.group) items.push(line('group', t(view.groupBy.includes(columnId) ? 'grid.header.ungroup' : 'grid.header.group')));
  items.push(line('autoFit', t('grid.header.autoFit')), line('select', t('grid.header.select'), model.bounds.rows > 0));
  if (features.columns) items.push(SEPARATOR, line('columns', t('grid.columns.open')));
  return items;
}

export function runHeaderAction<R>(rt: GridRuntime<R>, columnId: string, id: string, helpers: HeaderMenuHelpers): void {
  const { model } = rt;
  const { seeds, setView } = model;
  if (id.startsWith(HOST_PREFIX)) {
    rt.props.onHeaderMenuRun?.(id.slice(HOST_PREFIX.length), columnId);
    return;
  }
  switch (id) {
    case 'sortAsc': case 'sortDesc': setView((view) => ({ ...view, sort: withSort(view.sort, columnId, id === 'sortAsc' ? 'asc' : 'desc') })); break;
    case 'sortNone': setView((view) => ({ ...view, sort: withSort(view.sort, columnId, null) })); break;
    case 'filter': rt.openFilter(columnId); break;
    case 'filterNone': setView((view) => ({ ...view, filters: withFilter(view.filters, columnId, undefined) })); break;
    case 'freeze': setView((view) => freezeUpTo(seeds, view, columnId)); break;
    case 'unfreeze': setView((view) => freezeUpTo(seeds, view, null)); break;
    case 'pinRight': setView((view) => setColumnPin(seeds, view, columnId, 'right')); break;
    case 'unpin': setView((view) => setColumnPin(seeds, view, columnId, null)); break;
    case 'hide': setView((view) => setColumnHidden(seeds, view, columnId, true)); break;
    case 'group': setView((view) => toggleGroupBy(view, columnId)); break;
    case 'autoFit': helpers.autoFit(columnId); break;
    case 'select': {
      const col = model.columns.findIndex((column) => column.id === columnId);
      if (col >= 0) rt.setSelection(selectColumns(rt.selection, col, model.bounds, 'replace'));
      rt.focus();
      break;
    }
    case 'columns': rt.openColumns(); break;
  }
}
