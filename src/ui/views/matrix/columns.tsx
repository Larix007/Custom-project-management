// The columns of a matrix as the grid draws them: the fixed columns chosen
// (each reads and writes the record that owns its value, R-SMX-51), then, per
// type and under the band of its stage, the sub-item columns and the column
// of the type (R-SMX-09..12, R-SMX-14), then the total of the row (R-SMX-12).
import { fixedOwner, fixedValue } from '../../../application/matrix/derivations';
import type { MatrixTarget } from '../../../application/matrix/edits';
import type { MatrixModel, MatrixRow, TypeColumn } from '../../../application/matrix/model';
import type { Shown } from '../../../domain/matrix/cells';
import { cellState, lookOf } from '../../../domain/matrix/formats';
import { matrixRefusal } from '../../../domain/matrix/messages';
import type { MatrixWords, StateKey } from '../../../domain/matrix/options';
import type { FieldDef, FieldKind } from '../../../domain/model/schema';
import { editText, formatValue, readField } from '../../../domain/records';
import { listChoices, refChoices } from '../../kit/form';
import type { CellFormat, GridColumn } from '../../kit/grid';
import type { App } from '../../shell/app-model';

export const fixedId = (code: string): string => `f:${code}`;
export const typeId = (id: string): string => `t:${id}`;
export const subId = (type: string, title: string): string => `s:${type}:${title.toLowerCase()}`;
export const TOTAL_ID = 'total';

export interface MatrixColumns {
  columns: GridColumn<MatrixRow>[];
  /** What each column of the grid stands for, by its id. */
  targetOf(columnId: string, rowId: string): MatrixTarget | undefined;
  /** What a cell of a type or sub-item column shows; undefined for the others. */
  shownOf(columnId: string, row: MatrixRow): Shown | undefined;
  frozenCount: number;
  /** Every id a saved view may name, whatever the mode and the hidden stages. */
  allIds: string[];
  format(row: MatrixRow, column: GridColumn<MatrixRow>): CellFormat | undefined;
}

export function matrixWords(app: App): MatrixWords {
  const { t } = app;
  return {
    done: t('matrix.words.done'), cancelled: t('matrix.words.cancelled'), missing: t('matrix.words.missing'), noText: t('matrix.words.noText'),
    noStage: t('matrix.words.noStage'), allClosed: t('matrix.words.allClosed'), subItem: t('matrix.words.subItem'),
    noRate: t('matrix.words.noRate'), noRateCount: t('matrix.words.noRateCount'),
  };
}

export function matrixColumns(app: App, model: MatrixModel, words: MatrixWords): MatrixColumns {
  const { t } = app;
  const { lists, store } = app.ws;
  const { ctx, mode } = model;
  const { work, options } = ctx;
  const kinds = (kind: string) => app.plugins.fieldKinds.get(kind);
  const formats = app.formats();
  const formatOptions = { lists, kinds, group: formats.group, decimal: formats.decimal, date: formats.date, yes: t('kit.yes'), no: t('kit.no') };
  const readOnly = store.readOnly();
  const banner = (): string => t('readOnly.banner', { reason: readOnly.reason ?? '' });
  const targets = new Map<string, (rowId: string) => MatrixTarget>();
  const shown = new Map<string, (row: MatrixRow) => Shown>();
  const columns: GridColumn<MatrixRow>[] = [];
  const families = new Map(options.families.map((family) => [family.key, family]));
  const fieldOf = (entity: string | undefined, key: string | undefined): FieldDef | undefined =>
    (entity ? store.entityDef(entity)?.fields.find((field) => field.key === key) : undefined);
  const show = (field: FieldDef | undefined, value: unknown): string => {
    if (value === null || value === undefined || value === '') return '';
    if (!field) return String(value);
    if (field.kind === 'ref') return app.refLabel(field, String(value));
    return formatValue(field, value, formatOptions);
  };

  for (const column of model.fixed) {
    const id = fixedId(column.code);
    const family = families.get(column.family);
    // The field the column shows: of the owning entity, or of the sourcing line of its role.
    const field = column.entity ? fieldOf(column.entity, column.field) : column.role ? fieldOf(work.options.sourcing?.entity, column.role.field) : undefined;
    const pick = column.role?.pick === true;
    // R-SMX-31: a field looked up on the first line of a role reads as that field does (an amount as an amount, never its cents).
    const derivedField = column.derived?.name === 'roleField' ? fieldOf(work.options.sourcing?.entity, String(column.derived.field ?? '')) : undefined;
    const kind: FieldKind = column.derived || pick ? 'text' : field?.kind ?? 'text';
    targets.set(id, (rowId) => ({ kind: 'fixed', rowId, code: column.code }));
    const grid: GridColumn<MatrixRow> = {
      id, title: column.header, kind, width: column.width ?? 130, band: family?.caption ?? family?.label, bandColor: family?.color ?? options.defaultColor,
      value: (row) => fixedValue(model, column, row, words),
      text: (row) => show(column.derived ? derivedField : field, fixedValue(model, column, row, words)),
      editText: (row) => {
        const value = fixedValue(model, column, row, words);
        return !field || column.derived || pick || field.kind === 'list' || field.kind === 'ref' ? show(field, value) : editText(field, value, { kinds });
      },
      editable: () => {
        if (readOnly.on) return banner();
        if (!column.editable || column.derived) return app.say(matrixRefusal('MX_READ_ONLY_COLUMN', { column: column.header, variant: column.editedIn ?? '' }));
        return true;
      },
      parse: (typed, row) => {
        const owner = pick ? undefined : fixedOwner(ctx, column, row);
        // Without an owner the use case says why (R-SMX-55); a column that picks a record reads its text there (R-SMX-54).
        if (!owner) return { ok: true, value: typed.trim() === '' ? null : typed.trim() };
        const read = readField(owner.def, owner.field.key, typed, { lists, kinds, monthFirst: formats.monthFirst, refs: (target) => app.refs(owner.def, target, owner.rec), before: owner.rec });
        return read.ok ? read : { ok: false, problem: app.problemText(read.problem) };
      },
    };
    if (!column.derived && !pick && field?.kind === 'list') {
      grid.choices = (row) => listChoices(lists, field.list ?? '', fixedValue(model, column, row, words), t('kit.heldNote'));
    } else if (!column.derived && !pick && field?.kind === 'ref') {
      grid.choices = (row) => {
        const owner = fixedOwner(ctx, column, row);
        return owner ? refChoices(app.refs(owner.def, field, owner.rec), owner.rec[field.key], (ref) => app.refLabel(field, ref), t('kit.heldNote')) : [];
      };
    }
    columns.push(grid);
  }

  // What an item cell holds in the mode served.
  const itemFields = work.options.item.fields;
  const itemEntity = work.options.item.entity;
  const endField = fieldOf(itemEntity, itemFields.end);
  const amountField = mode.kind === 'amount' ? fieldOf(itemEntity, (itemFields as unknown as Record<string, string | undefined>)[mode.field ?? ''] ?? mode.field) : undefined;
  const cellKind: FieldKind = mode.kind === 'lead' ? 'integer' : mode.kind === 'amount' ? amountField?.kind ?? 'number' : 'text';
  const cellText = (cell: Shown): string => {
    if (cell.value === null) return '';
    if (cell.date) return show(endField, cell.value);
    // R-SMX-23: the note under the amount ("(CAD)", "(Completed)"); a cost no rate converts shows its text.
    if (mode.kind === 'amount') return typeof cell.value === 'number' ? `${show(amountField, cell.value)}${cell.note ? ` ${cell.note}` : ''}` : String(cell.value);
    return String(cell.value);
  };
  const cellEdit = (cell: Shown): string => {
    if (cell.value === null) return '';
    if (mode.kind === 'amount' && amountField) return editText(amountField, cell.value, { kinds });
    return String(cell.value);
  };
  const typed = (id: string, title: string, type: TypeColumn, read: (row: MatrixRow) => Shown): GridColumn<MatrixRow> => {
    shown.set(id, read);
    return {
      id, title, kind: cellKind, band: type.stage?.name ?? words.noStage, bandColor: type.stage?.color ?? options.defaultColor,
      width: mode.kind === 'text' ? 220 : 120,
      value: (row) => read(row).value,
      text: (row) => cellText(read(row)),
      editText: (row) => cellEdit(read(row)),
      editable: () => (readOnly.on ? banner() : true),
      parse: (text) => ({ ok: true, value: text.trim() }),
      aggregate: mode.kind === 'amount' ? 'sum' : false,
    };
  };
  const allIds = [...options.columns.map((column) => fixedId(column.code)), TOTAL_ID];
  for (const type of model.allTypes) {
    allIds.push(typeId(type.typeId), ...type.subTitles.map((title) => subId(type.typeId, title)));
  }
  for (const type of model.types) {
    const subs = model.subItems ? type.subTitles : [];
    const subColumns = subs.map((title) => {
      const id = subId(type.typeId, title);
      targets.set(id, (rowId) => ({ kind: 'sub', rowId, typeId: type.typeId, title }));
      return typed(id, t('matrix.cell.subHead', { subItem: words.subItem, title }), type, (row) => model.subCell(row.id, type.typeId, title).shown);
    });
    targets.set(typeId(type.typeId), (rowId) => ({ kind: 'item', rowId, typeId: type.typeId }));
    const own = typed(typeId(type.typeId), type.name, type, (row) => model.cell(row.id, type.typeId).shown);
    columns.push(...(options.subItemsFirst ? [...subColumns, own] : [own, ...subColumns]));
  }
  if (mode.kind === 'amount' && mode.total) {
    targets.set(TOTAL_ID, (rowId) => ({ kind: 'total', rowId }));
    columns.push({
      // The last column (R-SMX-12), kept in sight on the right however many types there are.
      id: TOTAL_ID, title: mode.total, kind: cellKind, width: 150, pin: 'right',
      value: (row) => model.total(row.id),
      text: (row) => `${show(amountField, model.total(row.id))}${model.totalNote(row.id) === '' ? '' : ` ${model.totalNote(row.id)}`}`,
      editable: () => app.say(matrixRefusal('MX_TOTAL')),
    });
  }

  const stateWord: Partial<Record<StateKey, string>> = {
    done: words.done, cancelled: words.cancelled, missing: words.missing, noText: words.noText, late: t('matrix.words.late'), soon: t('matrix.words.soon'),
    default: t('matrix.words.default'), total: t('matrix.words.total'),
  };
  return {
    columns, allIds,
    frozenCount: Math.max(1, model.fixed.filter((column) => ctx.sheet.keys.includes(column.code)).length),
    targetOf: (columnId, rowId) => targets.get(columnId)?.(rowId),
    shownOf: (columnId, row) => shown.get(columnId)?.(row),
    // R-SMX-35: the state of the cell, then the deadline relative to today.
    format(row, column) {
      const state: StateKey | undefined = column.id === TOTAL_ID ? 'total' : (() => {
        const cell = shown.get(column.id)?.(row);
        return cell ? cellState(cell, mode, model.today, options.soonDays) : undefined;
      })();
      const look = lookOf(options.looks, state);
      return state ? { tone: state, label: stateWord[state], color: look?.color, background: look?.background, bold: look?.bold } : undefined;
    },
  };
}
