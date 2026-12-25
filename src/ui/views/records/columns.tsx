// The columns of a list of records, derived from the entity definition: a
// field added to the schema appears in the grid (architecture § 5.1).
import { fieldLocksFor } from '../../../application/plugins/plugins';
import { effective } from '../../../domain/data/effective';
import type { Rec } from '../../../domain/model/records';
import type { EntityDef, FieldDef, ViewColumn } from '../../../domain/model/schema';
import { editText, formatValue, isSystemManaged, readField, type TreeRow } from '../../../domain/records';
import type { GridColumn } from '../../kit/grid';
import { listChoices, refChoices } from '../../kit/form/choices';
import { isLockedOnEdit } from '../../kit/form/model';
import { ColorSwatch } from '../../kit/inputs';
import { Pill, ProgressBar } from '../../kit/Pill';
import type { App } from '../../shell/app-model';

export type Row = TreeRow<Rec>;

export interface ColumnOptions {
  /** The columns of the view, in order; every visible field by default. */
  viewColumns?: readonly ViewColumn[];
  /** Fields the context already says (the project of the tasks of a project). */
  hidden?: readonly string[];
  /** Number of living records that use each record: the derived "Used" column. */
  used?: ReadonlyMap<string, number>;
  /** The rows are a tree: the title column is indented. */
  tree?: boolean;
}

export interface RecordColumns {
  columns: GridColumn<Row>[];
  frozenCount: number;
}

function isShown(field: FieldDef, hidden: ReadonlySet<string>): boolean {
  return !hidden.has(field.key) && field.kind !== 'json' && field.options?.hidden !== true;
}

export function recordColumns(app: App, def: EntityDef, options: ColumnOptions = {}): RecordColumns {
  const { t } = app;
  const { lists, store } = app.ws;
  // A kind of field a feature plugged in reads and writes its values its own way.
  const kinds = (kind: string) => app.plugins.fieldKinds.get(kind);
  const formats = app.formats();
  const hidden = new Set(options.hidden ?? []);
  const readOnly = store.readOnly();
  const titleKey = def.titleField ?? def.fields.find((field) => isShown(field, hidden))?.key;
  const specs: { field: FieldDef; view?: ViewColumn }[] = options.viewColumns
    ? options.viewColumns.filter((view) => view.hidden !== true)
      .map((view) => ({ field: def.fields.find((field) => field.key === view.field), view }))
      .filter((spec): spec is { field: FieldDef; view: ViewColumn } => spec.field !== undefined && isShown(spec.field, hidden))
    : def.fields.filter((field) => isShown(field, hidden)).map((field) => ({ field }));
  // Pinned columns first: they are the ones that stay in place.
  const ordered = [...specs.filter((spec) => spec.view?.pinned), ...specs.filter((spec) => !spec.view?.pinned)];
  const heldNote = t('kit.heldNote');
  // The locks of a record are asked once per record and version, not once per cell.
  const lockCache = new WeakMap<Rec, Record<string, string>>();
  const locksOf = (rec: Rec): Record<string, string> => {
    let locks = lockCache.get(rec);
    if (!locks) lockCache.set(rec, (locks = app.plugins.fieldLocks.ids().length === 0 ? {} : fieldLocksFor(app.plugins, app, def.key, rec)));
    return locks;
  };

  const columns = ordered.map(({ field, view }): GridColumn<Row> => {
    const isList = field.kind === 'list';
    const isRef = field.kind === 'ref';
    // R-DAT-85: a read-only copy of a linked record (the Project Number of a PN Level) stores nothing: the list shows what it follows.
    const follows = field.readOnly === true && field.inherit !== undefined;
    const read = (row: Row): unknown => (follows ? effective(store, app.ws.settings, def.key, row.rec, field.key) : row.rec[field.key]);
    const text = (row: Row): string => {
      const value = read(row);
      if (value === null || value === undefined || value === '') return '';
      if (isRef) return app.refLabel(field, String(value));
      if (field.kind === 'multiref') return (Array.isArray(value) ? value : [value]).map((id) => app.refLabel(field, String(id))).join('; ');
      return formatValue(field, value, { lists, kinds, group: formats.group, decimal: formats.decimal, date: formats.date, yes: t('kit.yes'), no: t('kit.no') });
    };
    const column: GridColumn<Row> = {
      id: field.key,
      title: view?.label ?? field.label,
      kind: field.kind,
      width: view?.width ?? (field.key === titleKey ? 280 : undefined),
      band: view?.family,
      value: read,
      text,
      editText: (row) => (isList || isRef ? text(row) : editText(field, row.rec[field.key], { kinds })),
      editable: (row) => {
        if (readOnly.on) return t('readOnly.banner', { reason: readOnly.reason ?? '' });
        if (view?.editable === false || isSystemManaged(field) || isLockedOnEdit(field)) return t('form.locked');
        // A value a feature computes from other records (R-BUD-87) takes no typing here either: the same reason as on the form.
        return locksOf(row.rec)[field.key] ?? true;
      },
      parse: (typed, row) => {
        const read = readField(def, field.key, typed, { lists, kinds, monthFirst: formats.monthFirst, refs: (target) => app.refs(def, target, row.rec), before: row.rec });
        return read.ok ? read : { ok: false, problem: app.problemText(read.problem) };
      },
    };
    if (isList) {
      column.choices = (row) => listChoices(lists, field.list ?? '', row.rec[field.key], heldNote);
      column.render = (row, shown) => {
        if (shown.length === 0) return '';
        const entry = lists.values(field.list ?? '').find((value) => value.value === row.rec[field.key]);
        return <Pill label={shown} color={entry?.color} off={entry ? !entry.active : true} />;
      };
    } else if (isRef) {
      column.choices = (row) => refChoices(app.refs(def, field, row.rec), row.rec[field.key], (id) => app.refLabel(field, id), heldNote);
    } else if (field.kind === 'percent' && field.min === 0 && field.max === 100) {
      column.width ??= 150;
      column.render = (row) => {
        const value = row.rec[field.key];
        return typeof value === 'number' ? <ProgressBar value={value} label={field.label} tone={value >= 100 ? 'green' : 'accent'} /> : '';
      };
    } else if (field.kind === 'color') {
      column.render = (row, shown) => (shown ? <><ColorSwatch value={shown} /> {shown}</> : '');
    }
    if (options.tree && field.key === titleKey) column.indent = (row) => row.depth;
    return column;
  });

  if (options.used) {
    const used = options.used;
    columns.push({
      id: '_used', title: t('records.used'), kind: 'integer', width: 90,
      value: (row) => used.get(row.rec.id) ?? 0,
      text: (row) => String(used.get(row.rec.id) ?? 0),
    });
  }
  return { columns, frozenCount: Math.max(1, ordered.filter((spec) => spec.view?.pinned).length) };
}

/** The texts a row is searched by: everything it shows. */
export function rowTexts(columns: readonly GridColumn<Row>[], row: Row): string[] {
  return [row.rec.id, ...columns.map((column) => column.text?.(row) ?? '')];
}
