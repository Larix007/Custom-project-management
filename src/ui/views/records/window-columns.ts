// The columns of a list of records as the windows of the pack describe them (`features.forms`): the fields
// shown, and the columns a feature computes for each row (F-SCH-26: the other current suppliers of a PN Level).
import type { ListWindowSpec } from '../../../domain/config/form-windows';
import type { ViewColumn } from '../../../domain/model/schema';
import type { GridColumn } from '../../kit/grid';
import type { App } from '../../shell/app-model';
import type { Row } from './columns';
import { formsFeature } from './window';

/** The computed columns of a list window: each asks its text of the list part it names. */
export function computedColumns(app: App, spec: ListWindowSpec): GridColumn<Row>[] {
  return spec.columns.filter((column) => column.part !== undefined && column.key !== undefined).map((column): GridColumn<Row> => {
    const text = (row: Row): string => app.plugins.listParts.get(column.part!)?.text(app, spec.entity, row.rec, column.key!) ?? '';
    return { id: `${column.part}:${column.key}`, title: column.label ?? column.key!, kind: 'text', width: column.width, aggregate: false, value: text, text };
  });
}

export const fieldColumns = (spec: ListWindowSpec): ViewColumn[] =>
  spec.columns.filter((column) => column.field !== undefined).map((column) => ({ field: column.field!, label: column.label, width: column.width }));

/** The computed columns every list of an entity shows: those of the first list window of the pack on that entity (none: undefined). */
export function entityComputedColumns(app: App, entity: string): GridColumn<Row>[] | undefined {
  const spec = (formsFeature(app).windows ?? []).find((window) => window.entity === entity && window.columns.some((column) => column.part !== undefined));
  return spec ? computedColumns(app, spec) : undefined;
}
