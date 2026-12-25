// The fixed cells of a matrix: the record that owns each value (R-SMX-51) and
// the computed columns, as derivations registered by name and declared -
// with their parameters - by the pack (R-SMX-28..32).
import { currentStepText, extraCount, flatText, statusWithStep } from '../../domain/matrix/derived';
import { typeHeader } from '../../domain/matrix/columns';
import type { DerivedSpec, FixedColumn, MatrixWords } from '../../domain/matrix/options';
import { effective } from '../../domain/data/effective';
import type { EntityDef, FieldDef } from '../../domain/model/schema';
import type { Rec } from '../../domain/model/records';
import { clean } from '../../domain/util/text';
import { sourcingLines } from '../work/sourcing-rules';
import type { MatrixContext } from './context';
import type { MatrixModel, MatrixRow } from './model';

/** A row, as far as the owners of its cells are concerned. */
export type RowRef = Pick<MatrixRow, 'id' | 'record'>;

export interface Owner {
  entity: string;
  rec: Rec;
  def: EntityDef;
  field: FieldDef;
}

/** The record an entity of the catalogue is for a row: the row itself, or the one a chain of its references leads to. */
export function ownerRecord(ctx: MatrixContext, entity: string, row: RowRef): Rec | undefined {
  const { work, sheet, level } = ctx;
  const path = sheet.owners[entity];
  if (path === undefined) return undefined;
  let rec: Rec | undefined = row.record;
  let def = work.reader.entityDef(level.entity);
  for (const step of path === '' ? [] : path.split('.')) {
    const ref: string | undefined = def?.fields.find((field) => field.key === step)?.ref;
    const id: string = clean(rec?.[step]);
    rec = ref && id !== '' ? work.reader.table(ref).get(id) : undefined;
    def = ref ? work.reader.entityDef(ref) : undefined;
  }
  return rec;
}

/** The lines of a sourcing role of a row, first first. */
export function roleLines(ctx: MatrixContext, row: RowRef, role: string): Rec[] {
  const { work, level } = ctx;
  const sourcing = work.options.sourcing;
  if (!sourcing || sourcing.level.toUpperCase() !== level.key.toUpperCase()) return [];
  return sourcingLines(work.reader, sourcing, row.id).filter((line) => clean(line[sourcing.fields.role]).toUpperCase() === role.toUpperCase());
}

/** R-SMX-51: the record that owns the value of a fixed cell, and its field. Undefined for a computed column or a record that is not there. */
export function fixedOwner(ctx: MatrixContext, column: FixedColumn, row: RowRef): Owner | undefined {
  const reader = ctx.work.reader;
  const make = (entity: string, rec: Rec | undefined, key: string | undefined): Owner | undefined => {
    const def = reader.entityDef(entity);
    const field = def?.fields.find((candidate) => candidate.key === key);
    return rec && def && field ? { entity, rec, def, field } : undefined;
  };
  if (column.role) {
    const sourcing = ctx.work.options.sourcing;
    const line = roleLines(ctx, row, column.role.role)[0];
    if (!sourcing || !line) return undefined;
    if (!column.entity) return make(sourcing.entity, line, column.role.field);
    const id = clean(line[column.role.field]);
    return make(column.entity, id === '' ? undefined : reader.table(column.entity).get(id), column.field);
  }
  if (!column.entity) return undefined;
  return make(column.entity, ownerRecord(ctx, column.entity, row), column.field);
}

export interface DerivationInput {
  spec: DerivedSpec;
  model: MatrixModel;
  row: MatrixRow;
  words: MatrixWords;
}

export type MatrixDerivation = (input: DerivationInput) => unknown;

/** R-SMX-28: the header of the open item of lowest rank on the row; hidden stages still count (R-SMX-10). */
export function currentStep({ model, row, words }: Pick<DerivationInput, 'model' | 'row' | 'words'>): string {
  const { ctx } = model;
  const statusField = ctx.work.options.item.fields.status;
  let open: string | undefined;
  let any = false;
  for (const type of model.allTypes) {
    const item = model.item(row.id, type.typeId);
    if (!item) continue;
    any = true;
    if (open === undefined && !model.closedOf(item[statusField])) open = typeHeader(type.stage?.name ?? '', type.name, words);
  }
  const lineStatus = ctx.sheet.statusField ? row.record[ctx.sheet.statusField] : undefined;
  return currentStepText(ctx.root, ctx.root ? null : model.closedOf(lineStatus), open, any, words);
}

const param = (spec: DerivedSpec, name: string): string => clean(spec[name]);

const DERIVATIONS = new Map<string, MatrixDerivation>([
  ['currentStep', currentStep],
  // R-SMX-29: the status of a record of the row with the current step.
  ['statusWithStep', (input) => {
    const { work } = input.model.ctx;
    const owner = ownerRecord(input.model.ctx, param(input.spec, 'entity'), input.row);
    // An empty status reads as the list says empty reads (the first value of the Tracker's lists).
    const status = owner ? effective(work.reader, work.settings, param(input.spec, 'entity'), owner, param(input.spec, 'field')) : '';
    return statusWithStep(status, currentStep(input));
  }],
  // R-SMX-30: the lines of a role beyond the first.
  ['roleExtraCount', ({ spec, model, row }) => extraCount(roleLines(model.ctx, row, param(spec, 'role')).length)],
  // R-SMX-31: a field of the first line of a role, read only.
  ['roleField', ({ spec, model, row }) => roleLines(model.ctx, row, param(spec, 'role'))[0]?.[param(spec, 'field')] ?? null],
  // R-SMX-31, C-SMX-80: the value a yearly table holds for a record of the row, for the current calendar year.
  ['yearValue', ({ spec, model, row }) => {
    const owner = ownerRecord(model.ctx, param(spec, 'owner'), row);
    const year = Number(model.today.slice(0, 4));
    if (!owner) return null;
    const found = model.ctx.work.reader.table(param(spec, 'entity')).find(param(spec, 'matchField'), owner.id)
      .find((rec) => Number(rec[param(spec, 'yearField')]) === year && !model.ctx.work.reader.isHidden(param(spec, 'entity'), rec.id));
    return found?.[param(spec, 'field')] ?? null;
  }],
  // R-SMX-32: a long text on one line.
  ['flatText', ({ spec, model, row }) => flatText(ownerRecord(model.ctx, param(spec, 'entity'), row)?.[param(spec, 'field')], typeof spec.max === 'number' ? spec.max : 255)],
]);

export function matrixDerivation(name: string): MatrixDerivation | undefined {
  return DERIVATIONS.get(name);
}

/** What a fixed cell holds: the value of the owning record, or what the derivation computes; null when there is nothing. */
export function fixedValue(model: MatrixModel, column: FixedColumn, row: MatrixRow, words: MatrixWords): unknown {
  if (column.derived) return matrixDerivation(column.derived.name)?.({ spec: column.derived, model, row, words }) ?? null;
  const owner = fixedOwner(model.ctx, column, row);
  return owner ? owner.rec[owner.field.key] ?? null : null;
}

/**
 * R-SCH-136 (Sch_LevelFields.AmountText): the currency of the amount a column reads on the first line of a
 * sourcing role ("12.5 USD" in the form of the line); '' for any other column, or when the line has no currency.
 */
export function roleAmountCurrency(ctx: MatrixContext, column: FixedColumn, row: RowRef): string {
  const sourcing = ctx.work.options.sourcing;
  const spec = column.derived?.name === 'roleField' ? column.derived : undefined;
  if (!spec || !sourcing?.fields.currency || !sourcing.amounts.includes(param(spec, 'field'))) return '';
  const line = roleLines(ctx, row, param(spec, 'role'))[0];
  return line ? clean(effective(ctx.work.reader, ctx.work.settings, sourcing.entity, line, sourcing.fields.currency)).toUpperCase() : '';
}
