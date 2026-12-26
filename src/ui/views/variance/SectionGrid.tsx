// One section of the report on the shared grid, read-only (F-VAR-17): the
// labels of the rows indented as their tree, each measure with its format,
// the unfavourable side in red (C-VAR-37), a month over a threshold flagged
// (C-VAR-54). The grid brings filter, sort, copy and export of what is shown.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { MenuItem } from '../../../application/commands';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { cellFormat, cellIsBad, cellNumber, cellText, type ReportRow, type ReportSection, type Signs } from '../../../domain/variance/report';
import { DataGrid, type CellFormat, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';

export interface SectionGridProps {
  section: ReportSection;
  signs: Signs;
  /** Double click on a row. */
  onOpen(row: ReportRow): void;
  onActive(row: ReportRow | null): void;
  menu(row: ReportRow | undefined): readonly MenuItem[];
  onMenu(id: string, row: ReportRow | undefined): void;
}

const LABEL = 'label';

/** Wide enough for its title, within reason: the reader may still resize it. */
const widthOf = (title: string, numeric: boolean): number => (numeric ? Math.min(250, Math.max(130, Math.round(title.length * 7) + 36)) : Math.max(170, Math.min(460, Math.round(title.length * 7) + 36)));

export function SectionGrid({ section, signs, onOpen, onActive, menu, onMenu }: SectionGridProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const columns = useMemo((): GridColumn<ReportRow>[] => [
    { id: LABEL, title: section.labelTitle, kind: 'text', width: 300, pin: 'left', value: (row) => row.label, indent: (row) => row.depth },
    ...section.columns.map((column): GridColumn<ReportRow> => {
      const numeric = column.format !== 'text';
      return {
        id: column.id, title: column.title, kind: numeric ? 'number' : 'text', width: widthOf(column.title, numeric),
        align: numeric ? 'right' : 'left', aggregate: false,
        // A text in a column of numbers (a status in place of an amount) stays a text.
        value: (row) => (cellFormat(column, row.cells[column.id]) === 'text' ? cellText(column, row.cells[column.id], signs) : cellNumber(row.cells[column.id])),
        text: (row) => cellText(column, row.cells[column.id], signs),
        render: (row, text) => { const hint = row.cells[column.id]?.hint; return hint ? <span title={hint} class="variance-hint">{text}</span> : text; },
      };
    }),
  ], [section.labelTitle, section.columns, signs.group, signs.decimal]);
  const byKey = useMemo(() => new Map(section.rows.map((row) => [row.key, row])), [section.rows]);
  const byId = new Map(section.columns.map((column) => [column.id, column]));
  const format = (row: ReportRow, column: GridColumn<ReportRow>): CellFormat | undefined => {
    if (column.id === LABEL) return row.muted ? { tone: 'muted', bold: row.bold } : row.bold ? { bold: true } : undefined;
    const def = byId.get(column.id);
    const cell = row.cells[column.id];
    if (!def || !cell) return undefined;
    if (cell.tone === 'alert') return { tone: 'alert', label: t('variance.tone.alert'), color: 'var(--red-dark)', background: 'var(--red-tint)', bold: true };
    if (cellIsBad(def, cell)) return { tone: 'bad', label: t('variance.tone.bad'), bold: row.bold };
    if (cell.tone === 'muted' || row.muted) return { tone: 'muted', label: t('variance.tone.muted'), bold: row.bold };
    return row.bold ? { bold: true } : undefined;
  };
  return (
    <div class="variance-section__grid" style={{ height: `calc(var(--row-height) * ${Math.max(section.rows.length, 1) + 1} + 64px)` }}>
      <DataGrid<ReportRow>
        testId={`variance-grid-${section.id}`} label={section.title} columns={columns} rows={section.rows} rowId={(row) => row.key}
        selectable={false} stateKey={`variance.${section.id}`} features={{ group: false }} format={format}
        // The levels keep their shape under a sort or a filter; a grand total keeps its place.
        outline={{ depth: (row) => row.depth, pinned: (row) => (row.kind !== 'total' ? undefined : section.rows[0] === row ? 'top' : 'bottom') }} rowClass={(row) => (row.italic ? 'variance-row--italic' : undefined)}
        emptyText={t('variance.empty.section')}
        onOpenRow={onOpen}
        onActiveCellChange={(rowId) => onActive(rowId ? byKey.get(rowId) ?? null : null)}
        menuItems={(target) => menu(target.rowIds[0] ? byKey.get(target.rowIds[0]) : undefined)}
        onMenuRun={(id, target) => onMenu(id, target.rowIds[0] ? byKey.get(target.rowIds[0]) : undefined)}
        onExport={(table, kind) => {
          const file = exportTable(app.env, { ...table, name: section.title }, kind, { csv: csvOptionsFor(app.ws.config.pack().locale) });
          app.notifier.note(t('records.exported', { file }));
        }}
      />
    </div>
  );
}
