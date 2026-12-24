// What the grid can be asked to do from outside its keys and its pointer:
// the commands of the registry (context menu, palette) and the tools of the
// status bar all come through here.
import { cellText } from './edits';
import { buildSheet } from './export';
import { AUTO_FIT_ROWS, fitWidth } from './header-drag';
import { activeCellState, clearSelection, clipboardOf, fillByKey, isBlockSelected, pasteContent } from './ops';
import type { GridRuntime } from './runtime';
import { clampedRanges, isFullRow, selectAll } from './selection';
import type { ExportFormat, GridActionId, GridApi, SelectedCell } from './types';
import { setColumnWidth } from './view-state';

/** Rows measured per column when every column is fitted at once. */
const FIT_ALL_ROWS = 300;

export function exportDisplayed<R>(rt: GridRuntime<R>, format: ExportFormat): void {
  const { model, props, t } = rt;
  props.onExport?.(buildSheet({
    name: props.label, columns: model.columns, widths: model.metrics.widths, display: model.display,
    frozenColumns: model.leftCount, frozenRows: model.view.frozenRows, titleOf: (id) => model.columnById.get(id)?.title,
    groupLabel: (title, text, count) => t('grid.group.label', { column: title, value: text === '' ? t('grid.blank') : text, count }),
  }), format);
}

/** Fits columns to their content; every column shown when none is named. */
export function autoFitColumns<R>(rt: GridRuntime<R>, columnIds?: readonly string[]): void {
  const root = rt.scroller();
  const { model } = rt;
  if (!root) return;
  const ids = columnIds ?? model.columns.map((column) => column.id);
  const limit = Math.min(model.bounds.rows, columnIds ? AUTO_FIT_ROWS : FIT_ALL_ROWS);
  const widths = new Map<string, number>();
  for (const id of ids) {
    const column = model.columnById.get(id);
    if (!column) continue;
    const texts: string[] = [];
    for (let index = 0; index < limit; index++) {
      const row = model.rowAt(index);
      if (row !== undefined) texts.push(cellText(column, row));
    }
    widths.set(id, fitWidth(root, column.title, texts, id));
  }
  model.setView((view) => {
    let next = view;
    for (const [id, width] of widths) next = setColumnWidth(model.seeds, next, id, width);
    return next;
  });
}

async function pasteFromSystem<R>(latest: () => GridRuntime<R>): Promise<void> {
  const content = { plain: '', html: '' };
  try {
    if (typeof navigator.clipboard.read === 'function') {
      for (const item of await navigator.clipboard.read()) {
        if (item.types.includes('text/plain')) content.plain = await (await item.getType('text/plain')).text();
        if (item.types.includes('text/html')) content.html = await (await item.getType('text/html')).text();
      }
    } else content.plain = await navigator.clipboard.readText();
  } catch {
    // The browser keeps the clipboard to itself: the keyboard still pastes.
    latest().say(latest().t('grid.pasteBlocked'));
    return;
  }
  pasteContent(latest(), content);
}

function copyToSystem<R>(rt: GridRuntime<R>, cut: boolean): void {
  rt.focus();
  // The copy event of the grid fills the clipboard with both flavours.
  if (document.execCommand(cut ? 'cut' : 'copy')) return;
  const content = clipboardOf(rt);
  if (!content) return;
  void navigator.clipboard?.writeText(content.plain);
  if (cut) clearSelection(rt, 'cut');
}

export function createGridApi<R>(latest: () => GridRuntime<R>): GridApi {
  const can = (action: GridActionId): true | string => {
    const rt = latest();
    const { model, t } = rt;
    switch (action) {
      case 'copy': return rt.hasSelection ? true : t('grid.noSelection');
      case 'cut': case 'clear': case 'paste': case 'fillDown': case 'fillRight': {
        if (!rt.hasSelection) return t('grid.noSelection');
        if (!rt.writable) return t('grid.readOnlyGrid');
        if ((action === 'fillDown' || action === 'fillRight') && !model.features.fill) return t('grid.readOnlyGrid');
        // One cell that cannot be changed says why; a block is tried cell by cell.
        return isBlockSelected(rt) ? true : activeCellState(rt);
      }
      case 'selectAll': return model.bounds.rows > 0 ? true : t('grid.empty');
      case 'find': return model.features.find ? true : t('grid.unavailable');
      case 'clearFilters': return model.filtered ? true : t('grid.noFilter');
      case 'columns': return model.features.columns ? true : t('grid.unavailable');
      case 'autoFit': return true;
      case 'exportCsv': case 'exportXlsx': return rt.props.onExport ? true : t('grid.unavailable');
    }
  };
  return {
    can,
    focus: () => latest().focus(),
    selectedCells() {
      const { model, selection, props } = latest();
      const out: SelectedCell[] = [];
      for (const range of clampedRanges(selection, model.bounds)) {
        const wholeRow = isFullRow(range, model.bounds);
        for (let index = range.top; index <= range.bottom; index++) {
          const row = model.rowAt(index);
          if (row === undefined) continue;
          for (let col = range.left; col <= range.right; col++) {
            const column = model.columns[col];
            if (column) out.push({ rowId: props.rowId(row), columnId: column.id, wholeRow });
          }
        }
      }
      return out;
    },
    run(action) {
      const rt = latest();
      if (can(action) !== true) return;
      switch (action) {
        case 'copy': copyToSystem(rt, false); break;
        case 'cut': copyToSystem(rt, true); break;
        case 'paste':
          rt.focus();
          void pasteFromSystem(latest);
          break;
        case 'clear': clearSelection(rt, 'clear'); break;
        case 'fillDown': fillByKey(rt, 'down'); break;
        case 'fillRight': fillByKey(rt, 'right'); break;
        case 'selectAll':
          rt.focus();
          rt.setSelection(selectAll(rt.model.bounds));
          break;
        case 'find': rt.openFind(); break;
        case 'clearFilters': rt.model.setView((view) => ({ ...view, filters: {} })); break;
        case 'columns': rt.openColumns(); break;
        case 'autoFit': autoFitColumns(rt); break;
        case 'exportCsv': exportDisplayed(rt, 'csv'); break;
        case 'exportXlsx': exportDisplayed(rt, 'xlsx'); break;
      }
    },
  };
}
